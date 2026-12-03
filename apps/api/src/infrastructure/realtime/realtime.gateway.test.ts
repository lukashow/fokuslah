import Redis from 'ioredis';
import { Server, type Socket } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../config/env';
import type { AuthTokenService } from '../../modules/auth/auth-token.service';
import { RealtimeEmitter } from './realtime-emitter';
import { RealtimeGateway } from './realtime.gateway';
import type { ModuleRef } from '@nestjs/core';
import { REALTIME_COMPANION_HANDLER } from './realtime-companion.handler';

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
  it.each([
    [true, 'WEB', ['enforcement:browser:user-1', 'enforcement:host:user-1']],
    [true, 'EXTENSION', ['enforcement:browser:user-1']],
    [true, 'ANDROID', []],
    [false, 'ANDROID', []],
    [false, 'EXTENSION', []],
    [false, 'WEB', []],
  ] as const)(
    'separates authenticated rooms: browser flag %s, client %s',
    (enabled, clientType, rooms) => {
      const gateway = new RealtimeGateway(
        { ...env, FEATURE_BROWSER_ENFORCEMENT: enabled },
        {} as RealtimeEmitter,
        {} as AuthTokenService,
      );
      const join = vi.fn();
      const on = vi.fn();
      const socket = {
        join,
        on,
        data: { user: { ...activeUser, clientType } },
      } as unknown as Parameters<RealtimeGateway['handleConnection']>[0];
      gateway.handleConnection(socket);
      const joined = new Set(join.mock.calls.map(([room]) => room));
      expect(joined).toEqual(
        new Set(['user:user-1', 'auth:session-1', `client:user-1:${clientType}`, ...rooms]),
      );
      expect(joined.has('companion:session-1')).toBe(false);
      expect(joined.has('enforcement:host:user-1')).toBe(enabled && clientType === 'WEB');
      expect(joined.has('enforcement:browser:user-1')).toBe(enabled && clientType !== 'ANDROID');
    },
  );
  it.each([false, true])('isolates a camera companion with browser flag %s', (enabled) => {
    const gateway = new RealtimeGateway(
      { ...env, FEATURE_BROWSER_ENFORCEMENT: enabled },
      {} as RealtimeEmitter,
      {} as AuthTokenService,
      {
        get: (key: symbol) =>
          key === REALTIME_COMPANION_HANDLER ? { announce: vi.fn() } : undefined,
      } as unknown as ModuleRef,
    );
    const join = vi.fn();
    gateway.handleConnection({
      join,
      on: vi.fn(),
      data: { user: { ...activeUser, clientType: 'CAMERA_COMPANION' } },
    } as unknown as Parameters<RealtimeGateway['handleConnection']>[0]);
    const joined = new Set(join.mock.calls.map(([room]) => room));
    expect(joined).toEqual(new Set(['auth:session-1', 'companion:session-1']));
    expect(joined.has('user:user-1')).toBe(false);
    expect(joined.has('enforcement:browser:user-1')).toBe(false);
    expect(joined.has('enforcement:host:user-1')).toBe(false);
  });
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
