import { hash } from 'bcrypt';
import type Redis from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import {
  EXTENSION_LOGIN_TOKEN_ALPHABET,
  EXTENSION_LOGIN_TOKEN_LENGTH,
  EXTENSION_LOGIN_TOKEN_TTL_SECONDS,
} from '@fokuslah/shared';
import { parseEnv } from '../../../config/env';
import type { Clock } from '../../../common/clock/clock';
import type { NotificationsService } from '../../notifications/notifications.service';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import type { AuthRepository, AuthSessionRow, UserRow } from '../auth.repository';
import type { AuthTokenService } from '../auth-token.service';
import { AuthService } from '../auth.service';
import type { FirebaseBroker } from '../firebase-broker';

const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 's'.repeat(32),
  NODE_ENV: 'test',
});

const fixedNow = new Date('2026-12-06T08:00:00.000Z');

function createFakeRedis() {
  const store = new Map<string, string>();
  const redis = {
    store,
    set: vi.fn(async (key: string, value: string, _ex?: string, _ttl?: number) => {
      store.set(key, value);
      return 'OK';
    }),
    eval: vi.fn(async (_script: string, _numKeys: number, key: string, expectedHash: string) => {
      const val = store.get(key);
      if (!val) return null;
      const sep = val.indexOf('|');
      const storedHash = sep >= 0 ? val.slice(0, sep) : val;
      if (storedHash === expectedHash) {
        store.delete(key);
        return val;
      }
      return null;
    }),
  };
  return redis;
}

function makeUser(overrides: Partial<UserRow> = {}): UserRow {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'google.user@example.test',
    passwordHash: null,
    firebaseUid: 'firebase-uid-123',
    displayName: 'Google User',
    displayNameRequired: false,
    role: 'USER',
    status: 'ACTIVE',
    emailVerifiedAt: fixedNow,
    termsAcceptedAt: fixedNow,
    termsVersion: '2026-11-01',
    userCategory: 'STUDENT',
    focusAims: [],
    onboardingCompletedAt: fixedNow,
    onboardingStep: 'DONE',
    deletionRequestedAt: null,
    deletionScheduledFor: null,
    createdAt: fixedNow,
    updatedAt: fixedNow,
    ...overrides,
  } as UserRow;
}

function makeSession(overrides: Partial<AuthSessionRow> = {}): AuthSessionRow {
  return {
    id: '00000000-0000-4000-8000-000000000099',
    userId: '00000000-0000-4000-8000-000000000001',
    clientType: 'WEB',
    firebaseAuthenticatedAt: fixedNow,
    revokedAt: null,
    expiresAt: new Date(fixedNow.getTime() + 60_000),
    ...overrides,
  } as AuthSessionRow;
}

function buildService(
  user: UserRow,
  session: AuthSessionRow,
  redis: ReturnType<typeof createFakeRedis> | Partial<Redis>,
) {
  const repository: Partial<AuthRepository> = {
    findUserById: vi.fn().mockResolvedValue(user),
    findUserByEmail: vi.fn().mockResolvedValue(user),
    findSessionByIdForUser: vi.fn().mockResolvedValue(session),
    createAuthSession: vi.fn().mockResolvedValue(session),
    updateLastActiveAt: vi.fn().mockResolvedValue(undefined),
    listGoalPeriods: vi.fn().mockResolvedValue([]),
    findPreferences: vi.fn().mockResolvedValue({
      locale: 'en',
      theme: 'SYSTEM',
      timezone: 'Asia/Kuala_Lumpur',
    }),
    insertAudit: vi.fn().mockResolvedValue(undefined),
  };
  const tokens: Partial<AuthTokenService> = {
    signAccessToken: vi.fn().mockReturnValue({
      accessToken: 'jwt-access-token',
      accessTokenExpiresAt: new Date(fixedNow.getTime() + 900_000),
    }),
  };
  const firebase: Partial<FirebaseBroker> = {
    identityStillCurrent: vi.fn().mockResolvedValue(true),
  };
  const service = new AuthService(
    repository as AuthRepository,
    tokens as AuthTokenService,
    {} as NotificationsService,
    { disconnectSession: vi.fn() } as unknown as RealtimeEmitter,
    { now: () => fixedNow } as Clock,
    env,
    redis as unknown as Redis,
    firebase as FirebaseBroker,
  );
  return { service, repository, firebase };
}

describe('CR-0039: Extension 8-character one-time login token', () => {
  it('issues an 8-char unambiguous token hashed in Redis with 300s TTL for ACTIVE users', async () => {
    const user = makeUser();
    const session = makeSession();
    const redis = createFakeRedis();
    const { service, repository } = buildService(user, session, redis);

    const issued = await service.issueExtensionLoginToken(user.id, session.id, {
      clientType: 'WEB',
      ip: '127.0.0.1',
    });

    expect(issued.token).toHaveLength(EXTENSION_LOGIN_TOKEN_LENGTH);
    for (const ch of issued.token) {
      expect(EXTENSION_LOGIN_TOKEN_ALPHABET).toContain(ch);
    }
    expect(issued.expiresAt).toBe(
      new Date(fixedNow.getTime() + EXTENSION_LOGIN_TOKEN_TTL_SECONDS * 1000).toISOString(),
    );
    expect(redis.set).toHaveBeenCalledWith(
      `fokuslah:ext-login-token:${user.id}`,
      expect.any(String),
      'EX',
      EXTENSION_LOGIN_TOKEN_TTL_SECONDS,
    );
    const stored = redis.store.get(`fokuslah:ext-login-token:${user.id}`) ?? '';
    expect(stored).not.toContain(issued.token);
    expect(repository.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_EXTENSION_TOKEN_ISSUED', userId: user.id }),
    );
  });

  it('rejects non-ACTIVE accounts with FORBIDDEN', async () => {
    const user = makeUser({ status: 'PENDING_DELETION' });
    const session = makeSession();
    const redis = createFakeRedis();
    const { service } = buildService(user, session, redis);

    await expect(
      service.issueExtensionLoginToken(user.id, session.id, { clientType: 'WEB' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('accepts the token case-insensitively on POST /auth/login for passwordless users and consumes it atomically (AC-AUTH-14)', async () => {
    const user = makeUser({ passwordHash: null });
    const session = makeSession();
    const redis = createFakeRedis();
    const { service, repository } = buildService(user, session, redis);

    const issued = await service.issueExtensionLoginToken(user.id, session.id, {
      clientType: 'WEB',
    });
    const formatted = `${issued.token.slice(0, 4).toLowerCase()}-${issued.token.slice(4).toLowerCase()}`;

    const result = await service.login(
      { email: user.email, password: formatted },
      { clientType: 'EXTENSION', ip: '127.0.0.1' },
    );

    expect(result.accessToken).toBe('jwt-access-token');
    expect(result.user.id).toBe(user.id);
    expect(repository.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_LOGIN_EXTENSION_TOKEN', userId: user.id }),
    );

    // Strictly single-use: second attempt fails with AUTH_INVALID_CREDENTIALS.
    await expect(
      service.login(
        { email: user.email, password: issued.token },
        { clientType: 'EXTENSION', ip: '127.0.0.1' },
      ),
    ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
  });

  it('invalidates the previous unused token when regenerated', async () => {
    const user = makeUser({ passwordHash: null });
    const session = makeSession();
    const redis = createFakeRedis();
    const { service } = buildService(user, session, redis);

    const first = await service.issueExtensionLoginToken(user.id, session.id, {
      clientType: 'WEB',
    });
    const second = await service.issueExtensionLoginToken(user.id, session.id, {
      clientType: 'WEB',
    });

    if (first.token !== second.token) {
      await expect(
        service.login({ email: user.email, password: first.token }, { clientType: 'EXTENSION' }),
      ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
    }
    const ok = await service.login(
      { email: user.email, password: second.token },
      { clientType: 'EXTENSION' },
    );
    expect(ok.accessToken).toBe('jwt-access-token');
  });

  it('preserves legacy passwordHash login even if Redis throws during token lookup', async () => {
    const passwordHash = await hash('LegacyPass99', 4);
    const user = makeUser({ passwordHash, firebaseUid: null });
    const session = makeSession({ firebaseAuthenticatedAt: null });
    const failingRedis = {
      eval: vi.fn().mockRejectedValue(new Error('redis down')),
    };
    const { service } = buildService(user, session, failingRedis);

    const result = await service.login(
      { email: user.email, password: 'LegacyPass99' },
      { clientType: 'EXTENSION' },
    );
    expect(result.accessToken).toBe('jwt-access-token');
  });
});
