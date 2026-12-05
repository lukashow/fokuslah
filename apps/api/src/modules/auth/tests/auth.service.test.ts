import type Redis from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../../config/env';
import { AppException } from '../../../common/errors/app.exception';
import type { Clock } from '../../../common/clock/clock';
import type { NotificationsService } from '../../notifications/notifications.service';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import type { AuthRepository, UserRow } from '../auth.repository';
import type { AuthTokenService } from '../auth-token.service';
import { AuthService } from '../auth.service';
import type { FirebaseBroker } from '../firebase-broker';

const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 's'.repeat(32),
  NODE_ENV: 'test',
});

function serviceWith(repository: Partial<AuthRepository>): AuthService {
  return new AuthService(
    repository as AuthRepository,
    {} as AuthTokenService,
    {} as NotificationsService,
    { disconnectSession: vi.fn() } as unknown as RealtimeEmitter,
    { now: () => new Date('2026-01-01T00:00:00Z') } as Clock,
    env,
    {} as Redis,
    {} as FirebaseBroker,
  );
}

const registration = {
  email: 'student@example.test',
  displayName: 'A Student',
  password: 'focus1234',
  termsVersion: '2026-11-01',
  timezone: 'Asia/Kuala_Lumpur',
};

describe('AuthService.register', () => {
  it('maps a concurrent duplicate insert to AUTH_EMAIL_TAKEN (FR-AUTH-02)', async () => {
    const repository = {
      findUserByEmail: vi.fn().mockResolvedValue(undefined),
      createUser: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('duplicate'), { code: '23505', constraint: 'users_email_uq' }),
        ),
    };
    const service = serviceWith(repository);

    await expect(service.register(registration, { clientType: 'WEB' })).rejects.toMatchObject({
      code: 'AUTH_EMAIL_TAKEN',
    });
    await expect(service.register(registration, { clientType: 'WEB' })).rejects.toBeInstanceOf(
      AppException,
    );
  });

  it('rethrows a unique violation on another constraint of the transaction', async () => {
    const failure = Object.assign(new Error('duplicate'), {
      code: '23505',
      constraint: 'user_preferences_pkey',
    });
    const service = serviceWith({
      findUserByEmail: vi.fn().mockResolvedValue(undefined),
      createUser: vi.fn().mockRejectedValue(failure),
    });

    await expect(service.register(registration, { clientType: 'WEB' })).rejects.toBe(failure);
  });

  it('rethrows an unrelated insert failure instead of masking it', async () => {
    const failure = new Error('connection lost');
    const service = serviceWith({
      findUserByEmail: vi.fn().mockResolvedValue(undefined),
      createUser: vi.fn().mockRejectedValue(failure),
    });

    await expect(service.register(registration, { clientType: 'WEB' })).rejects.toBe(failure);
  });

  it('keeps the pre-check fast path for an existing email', async () => {
    const repository = {
      findUserByEmail: vi.fn().mockResolvedValue({ id: 'existing' } as UserRow),
      createUser: vi.fn(),
    };
    const service = serviceWith(repository);

    await expect(service.register(registration, { clientType: 'WEB' })).rejects.toMatchObject({
      code: 'AUTH_EMAIL_TAKEN',
    });
    expect(repository.createUser).not.toHaveBeenCalled();
  });
});
