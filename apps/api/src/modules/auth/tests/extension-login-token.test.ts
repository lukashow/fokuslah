import { hash } from 'bcrypt';
import type Redis from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import { EXTENSION_LOGIN_TOKEN_LENGTH } from '@fokuslah/shared';
import { parseEnv } from '../../../config/env';
import type { Clock } from '../../../common/clock/clock';
import type { NotificationsService } from '../../notifications/notifications.service';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import type { AuthRepository, AuthSessionRow, UserRow } from '../auth.repository';
import { hashToken, type AuthTokenService } from '../auth-token.service';
import { AuthService } from '../auth.service';
import type { FirebaseBroker } from '../firebase-broker';

const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 's'.repeat(32),
  NODE_ENV: 'test',
});

const fixedNow = new Date('2026-12-06T08:00:00.000Z');

function makeUser(overrides: Partial<UserRow> = {}): UserRow {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'google.user@example.test',
    passwordHash: null,
    signInTokenHash: null,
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
    verifiedFirebaseMethod: 'google.com',
    revokedAt: null,
    expiresAt: new Date(fixedNow.getTime() + 60_000),
    ...overrides,
  } as AuthSessionRow;
}

function buildService(user: UserRow, session: AuthSessionRow, now: () => Date = () => fixedNow) {
  const repository: Partial<AuthRepository> = {
    rotateSignInToken: vi.fn(async (input) => {
      if (user.signInTokenHash !== input.expectedHash) return false;
      user.signInTokenHash = input.hash;
      user.signInTokenFirebaseAuthenticatedAt = input.firebaseAuthenticatedAt;
      return true;
    }),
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
    { now } as Clock,
    env,
    {} as Redis,
    firebase as FirebaseBroker,
  );
  return { service, repository, firebase };
}

describe('CR-0046 shared permanent sign-in token', () => {
  it('stores only a hash and reuses the same credential across Web and Extension after five minutes', async () => {
    const user = makeUser();
    const session = makeSession();
    let clockNow = fixedNow;
    const { service, repository } = buildService(user, session, () => clockNow);
    const first = await service.issueExtensionLoginToken(user.id, session.id, {
      clientType: 'WEB',
    });
    expect(first.token).toHaveLength(EXTENSION_LOGIN_TOKEN_LENGTH);
    expect(first.generatedAt).toBe(fixedNow.toISOString());
    expect(first).not.toHaveProperty('expiresAt');
    expect(repository.rotateSignInToken).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: user.id,
        sessionId: session.id,
        firebaseUid: user.firebaseUid,
        expectedHash: null,
        hash: hashToken(first.token),
        firebaseAuthenticatedAt: fixedNow,
      }),
    );

    clockNow = new Date(fixedNow.getTime() + 86_400_000);
    for (const clientType of ['WEB', 'EXTENSION', 'WEB'] as const) {
      const result = await service.login(
        { email: user.email, password: first.token },
        { clientType },
      );
      expect(result.user.id).toBe(user.id);
      expect(repository.createAuthSession).toHaveBeenLastCalledWith(
        expect.objectContaining({
          clientType,
          firebaseAuthenticatedAt: fixedNow,
        }),
      );
    }
    expect(repository.rotateSignInToken).toHaveBeenCalledTimes(1);
  });

  it('rejects the old token on both clients after explicit regeneration', async () => {
    const user = makeUser();
    const session = makeSession();
    const { service } = buildService(user, session);
    const first = await service.issueExtensionLoginToken(user.id, session.id, {
      clientType: 'WEB',
    });
    const next = await service.issueExtensionLoginToken(
      user.id,
      session.id,
      { clientType: 'WEB' },
      'REGENERATE',
    );
    for (const clientType of ['WEB', 'EXTENSION'] as const) {
      await expect(
        service.login({ email: user.email, password: first.token }, { clientType }),
      ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
      await expect(
        service.login({ email: user.email, password: next.token }, { clientType }),
      ).resolves.toMatchObject({ user: { id: user.id } });
    }
  });

  it('cannot replace a token with a fresh-tab Generate request or two simultaneous first requests', async () => {
    const user = makeUser();
    const session = makeSession();
    const { service } = buildService(user, session);
    const client = { clientType: 'WEB' } as const;
    expect(await service.signInTokenStatus(user.id)).toEqual({ configured: false });
    const requests = await Promise.allSettled([
      service.issueExtensionLoginToken(user.id, session.id, client, 'GENERATE'),
      service.issueExtensionLoginToken(user.id, session.id, client, 'GENERATE'),
    ]);
    expect(requests.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    const currentHash = user.signInTokenHash;
    expect(await service.signInTokenStatus(user.id)).toEqual({ configured: true });
    await expect(
      service.issueExtensionLoginToken(user.id, session.id, client, 'GENERATE'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(user.signInTokenHash).toBe(currentHash);
  });

  it.each([
    { revokedAt: fixedNow },
    { firebaseAuthenticatedAt: new Date(fixedNow.getTime() - 301_000) },
    { verifiedFirebaseMethod: null },
    { clientType: 'EXTENSION' as const },
  ])('does not rotate from an ineligible session: %o', async (invalid) => {
    const user = makeUser();
    const session = makeSession(invalid);
    const { service, repository } = buildService(user, session);
    await expect(
      service.issueExtensionLoginToken(user.id, session.id, { clientType: 'WEB' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(repository.rotateSignInToken).not.toHaveBeenCalled();
  });

  it('fails closed when upstream authentication proof no longer holds', async () => {
    const user = makeUser();
    const session = makeSession();
    const { service, firebase } = buildService(user, session);
    const first = await service.issueExtensionLoginToken(user.id, session.id, {
      clientType: 'WEB',
    });
    vi.mocked(firebase.identityStillCurrent)?.mockResolvedValue(false);
    await expect(
      service.login({ email: user.email, password: first.token }, { clientType: 'WEB' }),
    ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
  });

  it('preserves a legacy-backed token when the owner adds a social method', async () => {
    const passwordHash = await hash('old-password', 4);
    const user = makeUser({ firebaseUid: null, passwordHash });
    const session = makeSession({
      firebaseAuthenticatedAt: null,
      verifiedFirebaseMethod: null,
      legacyPasswordVerifiedAt: fixedNow,
      legacyPasswordProofVersion: hashToken(passwordHash),
    });
    const { service, firebase } = buildService(user, session);
    const web = { clientType: 'WEB' } as const;
    const first = await service.issueExtensionLoginToken(user.id, session.id, web);
    user.firebaseUid = 'firebase-uid-after-link';
    const login = await service.login(
      { email: user.email, password: first.token },
      { clientType: 'EXTENSION' },
    );
    expect(login.user.id).toBe(user.id);
    const next = await service.issueExtensionLoginToken(user.id, session.id, web, 'REGENERATE');
    expect(next.token).not.toBe(first.token);
    expect(firebase.identityStillCurrent).not.toHaveBeenCalled();
  });

  it('retains legacy administrator password access during transition', async () => {
    const user = makeUser({
      role: 'ADMIN',
      firebaseUid: null,
      passwordHash: await hash('old-password', 4),
    });
    const { service } = buildService(user, makeSession());
    await expect(
      service.login({ email: user.email, password: 'old-password' }, { clientType: 'WEB' }),
    ).resolves.toMatchObject({ user: { id: user.id, role: 'ADMIN' } });
  });
});
