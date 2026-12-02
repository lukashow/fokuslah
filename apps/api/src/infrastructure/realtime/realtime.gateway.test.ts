import Redis from 'ioredis';
import { Server, type Socket } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../config/env';
import type { AuthTokenService } from '../../modules/auth/auth-token.service';
import { RealtimeEmitter } from './realtime-emitter';
import { RealtimeGateway } from './realtime.gateway';

const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/fokuslah_test',
  REDIS_URL: 'redis://localhost/15',
  JWT_ACCESS_SECRET: 'r'.repeat(32),
});

const activeUser = {
  id: 'user-1',
  role: 'USER',
  status: 'ACTIVE',
  authSessionId: 'session-1',
  clientType: 'WEB',
};

function authorizeWith(token: unknown, verify = vi.fn()) {
  const io = new Server();
  const use = vi.spyOn(io, 'use');
  const gateway = new RealtimeGateway(
    env,
    new RealtimeEmitter(new Redis(env.REDIS_URL, { lazyConnect: true })),
    { verifyAccessToken: verify } as unknown as AuthTokenService,
  );
  gateway.afterInit(io);
  const [authenticate] = use.mock.calls[0]!;
  const socket = { handshake: { auth: { token } }, data: {} } as unknown as Socket & {
    data: { user?: unknown };
  };
  const next = vi.fn();
  authenticate(socket, next);
  return { next, socket };
}

describe('RealtimeGateway authentication', () => {
  it('rejects an invalid or missing token with UNAUTHENTICATED', () => {
    const verify = vi.fn().mockReturnValue(null);
    const { next } = authorizeWith('not-a-jwt', verify);
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ data: { code: 'UNAUTHENTICATED' } }),
    );
  });

  it('rejects companion tokens when no companion handler can authorize them', () => {
    const { next } = authorizeWith(
      'token',
      vi.fn().mockReturnValue({ ...activeUser, clientType: 'CAMERA_COMPANION' }),
    );
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ data: { code: 'FORBIDDEN' } }));
  });

  it('rejects unverified and pending-deletion accounts with their gate code', () => {
    const unverified = authorizeWith(
      'token',
      vi.fn().mockReturnValue({ ...activeUser, status: 'PENDING_VERIFICATION' }),
    );
    expect(unverified.next).toHaveBeenCalledWith(
      expect.objectContaining({ data: { code: 'AUTH_EMAIL_NOT_VERIFIED' } }),
    );

    const deleting = authorizeWith(
      'token',
      vi.fn().mockReturnValue({ ...activeUser, status: 'PENDING_DELETION' }),
    );
    expect(deleting.next).toHaveBeenCalledWith(
      expect.objectContaining({ data: { code: 'ACCOUNT_PENDING_DELETION' } }),
    );
  });

  it('attaches an active user so the connection can join its room', () => {
    const { next, socket } = authorizeWith('token', vi.fn().mockReturnValue(activeUser));
    expect(next).toHaveBeenCalledWith();
    expect(socket.data.user).toEqual({
      id: 'user-1',
      status: 'ACTIVE',
      authSessionId: 'session-1',
      clientType: 'WEB',
    });
  });
});
