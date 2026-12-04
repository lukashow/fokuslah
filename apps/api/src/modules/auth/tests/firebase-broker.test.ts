import type Redis from 'ioredis';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../common/clock/clock';
import { parseEnv } from '../../../config/env';
import { FirebaseBroker } from '../firebase-broker';

const provider = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock('firebase-admin/app', () => ({
  getApps: () => [{ name: 'fokuslah-web-auth-qa-auth-fixture' }],
}));
vi.mock('firebase-admin/auth', () => ({ getAuth: () => provider }));

describe('FirebaseBroker identity verification', () => {
  const env = parseEnv({
    DATABASE_URL: 'postgresql://localhost/db',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 's'.repeat(32),
    NODE_ENV: 'test',
    FEATURE_FIREBASE_AUTH: 'true',
    FIREBASE_AUTH_PROJECT_ID: 'qa-auth-fixture',
    FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64: 'fixture',
  });
  const broker = new FirebaseBroker(env, {} as Redis, {} as Clock);
  const authTime = new Date('2026-12-04T00:00:00Z');
  function claims(verified: boolean, signInProvider: string) {
    return {
      uid: 'fixture-uid',
      email: ' Test@Example.test ',
      email_verified: verified,
      auth_time: +authTime / 1000,
      firebase: { sign_in_provider: signInProvider },
    };
  }

  beforeEach(() => vi.resetAllMocks());

  it.each(['password', 'google.com', 'github.com'])('checks revocation for %s', async (method) => {
    provider.verifyIdToken.mockResolvedValue(claims(true, method));
    await expect(broker.verify('fixture-token')).resolves.toEqual({
      uid: 'fixture-uid',
      email: 'test@example.test',
      authenticatedAt: +authTime / 1000,
    });
    expect(provider.verifyIdToken).toHaveBeenCalledWith('fixture-token', true);
  });

  it('rejects a revoked token, an unverified email, and an unsupported provider', async () => {
    provider.verifyIdToken
      .mockRejectedValueOnce(new Error('fixture revoked'))
      .mockResolvedValueOnce(claims(false, 'github.com'))
      .mockResolvedValueOnce(claims(true, 'anonymous'));
    await expect(broker.verify('fixture')).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
    });
    await expect(broker.verify('fixture')).rejects.toMatchObject({
      code: 'AUTH_EMAIL_NOT_VERIFIED',
    });
    await expect(broker.verify('fixture')).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
    });
  });

  it('distinguishes an omitted valid-since from a later revocation and unavailable provider', async () => {
    provider.getUser
      .mockResolvedValueOnce({ disabled: false })
      .mockResolvedValueOnce({
        disabled: false,
        tokensValidAfterTime: new Date(+authTime + 1000).toUTCString(),
      })
      .mockResolvedValueOnce({ disabled: true })
      .mockRejectedValueOnce({ code: 'auth/user-not-found' })
      .mockRejectedValueOnce(new Error('fixture unavailable'));
    await expect(broker.identityStillCurrent('fixture-uid', authTime)).resolves.toBe(true);
    for (let attempt = 0; attempt < 3; attempt++)
      await expect(broker.identityStillCurrent('fixture-uid', authTime)).resolves.toBe(false);
    await expect(broker.identityStillCurrent('fixture-uid', authTime)).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
    });
  });
});
