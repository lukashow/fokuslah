import Redis from 'ioredis';
import { Server, type Socket } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../config/env';
import { RealtimeEmitter } from './realtime-emitter';
import { RealtimeGateway } from './realtime.gateway';

describe('RealtimeGateway', () => {
  it('rejects handshakes before room or Redis access until account authentication is implemented', () => {
    const env = parseEnv({
      DATABASE_URL: 'postgresql://localhost/fokuslah_test',
      REDIS_URL: 'redis://localhost/15',
      JWT_ACCESS_SECRET: 'r'.repeat(32),
    });
    const redis = new Redis(env.REDIS_URL, { lazyConnect: true });
    try {
      const io = new Server(); // No network listener.
      const use = vi.spyOn(io, 'use');
      new RealtimeGateway(env, new RealtimeEmitter(redis)).afterInit(io);
      const [authorize] = use.mock.calls[0]!;
      const next = vi.fn();
      authorize({ handshake: { auth: { token: 'unverified' } } } as unknown as Socket, next);
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ data: { code: 'UNAUTHENTICATED' } }),
      );
      expect(redis.status).toBe('wait');
    } finally {
      redis.disconnect();
    }
  });
});
