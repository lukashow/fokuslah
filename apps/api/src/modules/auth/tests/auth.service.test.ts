import { createHash } from 'node:crypto';
import type Redis from 'ioredis';
import { TERMS_VERSION } from '@fokuslah/shared';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../../config/env';
import { AppException } from '../../../common/errors/app.exception';
import type { Clock } from '../../../common/clock/clock';
import type { NotificationsService } from '../../notifications/notifications.service';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import type { AuthRepository, AuthSessionRow, UserRow } from '../auth.repository';
import type { AuthTokenService } from '../auth-token.service';
import { AuthService } from '../auth.service';
import type { FirebaseBroker, FirebaseIdentity } from '../firebase-broker';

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
    { identityStillCurrent: vi.fn().mockResolvedValue(true) } as unknown as FirebaseBroker,
  );
}

const signup = {
  intent: 'SIGNUP',
  idToken: 'test-id-token',
  displayName: 'A Student',
  acceptTerms: true,
  termsVersion: TERMS_VERSION,
} as const;

const googleIdentity: FirebaseIdentity = {
  uid: 'firebase-user-1',
  email: 'student@example.test',
  method: 'google.com',
  subject: 'google-student-1',
  authenticatedAt: 1_767_225_600,
};

describe('AuthService.exchangeFirebase social signup', () => {
  const client = { clientType: 'WEB' } as const;
  const emptyIdentity = { findUserByFirebaseUid: vi.fn().mockResolvedValue(undefined) };

  it('maps a concurrent duplicate email insert to AUTH_EMAIL_TAKEN (FR-AUTH-02)', async () => {
    const repository = {
      ...emptyIdentity,
      findUserByEmail: vi.fn().mockResolvedValue(undefined),
      createUser: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('duplicate'), { code: '23505', constraint: 'users_email_uq' }),
        ),
    };
    const service = serviceWith(repository);

    await expect(service.exchangeFirebase(googleIdentity, signup, client)).rejects.toMatchObject({
      code: 'AUTH_EMAIL_TAKEN',
    });
    await expect(service.exchangeFirebase(googleIdentity, signup, client)).rejects.toBeInstanceOf(
      AppException,
    );
  });

  it('rethrows a unique violation on another constraint of the transaction', async () => {
    const failure = Object.assign(new Error('duplicate'), {
      code: '23505',
      constraint: 'user_preferences_pkey',
    });
    const service = serviceWith({
      ...emptyIdentity,
      findUserByEmail: vi.fn().mockResolvedValue(undefined),
      createUser: vi.fn().mockRejectedValue(failure),
    });
    await expect(service.exchangeFirebase(googleIdentity, signup, client)).rejects.toBe(failure);
  });

  it('rethrows an unrelated insert failure instead of masking it', async () => {
    const failure = new Error('connection lost');
    const service = serviceWith({
      ...emptyIdentity,
      findUserByEmail: vi.fn().mockResolvedValue(undefined),
      createUser: vi.fn().mockRejectedValue(failure),
    });
    await expect(service.exchangeFirebase(googleIdentity, signup, client)).rejects.toBe(failure);
  });

  it('checks existing email ownership before attempting to create a new social user', async () => {
    const repository = {
      ...emptyIdentity,
      findUserByEmail: vi.fn().mockResolvedValue({ id: 'existing' } as UserRow),
      createUser: vi.fn(),
    };
    const service = serviceWith(repository);

    await expect(service.exchangeFirebase(googleIdentity, signup, client)).rejects.toMatchObject({
      code: 'AUTH_EMAIL_TAKEN',
    });
    expect(repository.createUser).not.toHaveBeenCalled();
  });
});

describe('AuthService PKCE handoff', () => {
  const verifier = 'a'.repeat(43);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const now = new Date('2026-01-01T00:00:00Z');
  const firebaseAuthAt = new Date('2025-12-31T23:55:00Z');

  function makeRedisMock() {
    const store = new Map<string, string>();
    return {
      set: vi.fn(async (key: string, value: string) => {
        store.set(key, value);
        return 'OK';
      }),
      getdel: vi.fn(async (key: string) => {
        const v = store.get(key) ?? null;
        store.delete(key);
        return v;
      }),
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      del: vi.fn(async (key: string) => (store.delete(key) ? 1 : 0)),
    } as unknown as Redis;
  }

  function makeFixture(firebaseUid: string | null = 'fb-uid-1') {
    const user = {
      id: 'user-1',
      email: 'student@example.test',
      displayName: 'Student',
      displayNameRequired: false,
      firebaseUid,
      passwordHash: firebaseUid ? null : 'hash',
      role: 'USER',
      status: 'ACTIVE',
      emailVerifiedAt: now,
      onboardingCompletedAt: now,
      userCategory: null,
      focusAims: [],
      timezone: 'Asia/Kuala_Lumpur',
      locale: 'en',
      termsVersion: '2026-11-01',
      termsAcceptedAt: now,
    } as unknown as UserRow;
    const webSession = {
      id: 'sess-web-1',
      userId: user.id,
      clientType: 'WEB',
      familyId: 'fam-1',
      refreshTokenHash: 'h',
      firebaseAuthenticatedAt: firebaseUid ? firebaseAuthAt : null,
      revokedAt: null,
      expiresAt: new Date('2026-01-10T00:00:00Z'),
    } as unknown as AuthSessionRow;
    const repository = {
      findUserById: vi.fn().mockResolvedValue(user),
      findSessionByIdForUser: vi.fn().mockResolvedValue(webSession),
      findPreferences: vi.fn().mockResolvedValue({}),
      listGoalPeriods: vi.fn().mockResolvedValue([]),
      createAuthSession: vi.fn().mockResolvedValue({ id: 'sess-android-1' }),
      updateLastActiveAt: vi.fn().mockResolvedValue(undefined),
      insertAudit: vi.fn().mockResolvedValue(undefined),
    };
    const tokens = {
      signAccessToken: vi.fn().mockReturnValue({
        accessToken: 'jwt-android',
        accessTokenExpiresAt: new Date('2026-01-01T00:15:00Z'),
      }),
    } as unknown as AuthTokenService;
    const firebase = {
      identityStillCurrent: vi.fn().mockResolvedValue(true),
    } as unknown as FirebaseBroker;
    const redis = makeRedisMock();
    const service = new AuthService(
      repository as unknown as AuthRepository,
      tokens,
      {} as NotificationsService,
      { disconnectSession: vi.fn() } as unknown as RealtimeEmitter,
      { now: () => now } as Clock,
      env,
      redis,
      firebase,
    );
    return { service, repository, firebase, user };
  }

  it('issues a one-time PKCE code and exchanges it for an ANDROID session', async () => {
    const { service, repository } = makeFixture('fb-uid-1');

    const issued = await service.issueHandoff(
      'user-1',
      'sess-web-1',
      { codeChallenge: challenge, clientType: 'ANDROID' },
      { clientType: 'WEB' },
    );
    expect(issued.expiresInSeconds).toBe(120);

    const exchanged = await service.exchangeHandoff(
      { code: issued.code, codeVerifier: verifier },
      { clientType: 'ANDROID' },
    );
    expect(exchanged.accessToken).toBe('jwt-android');
    expect(exchanged.refreshToken).toBeTruthy();
    expect(repository.createAuthSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        clientType: 'ANDROID',
        firebaseAuthenticatedAt: firebaseAuthAt,
      }),
    );

    // One-time consumption: replaying the same code fails.
    await expect(
      service.exchangeHandoff(
        { code: issued.code, codeVerifier: verifier },
        { clientType: 'ANDROID' },
      ),
    ).rejects.toMatchObject({ code: 'AUTH_TOKEN_INVALID' });
  });

  it('rejects a wrong PKCE code verifier', async () => {
    const { service } = makeFixture('fb-uid-1');
    const issued = await service.issueHandoff(
      'user-1',
      'sess-web-1',
      { codeChallenge: challenge, clientType: 'ANDROID' },
      { clientType: 'WEB' },
    );

    await expect(
      service.exchangeHandoff(
        { code: issued.code, codeVerifier: 'b'.repeat(43) },
        { clientType: 'ANDROID' },
      ),
    ).rejects.toMatchObject({ code: 'AUTH_TOKEN_INVALID' });
  });

  it('rejects clientType mismatch between issued and exchanged client', async () => {
    const { service } = makeFixture(null);
    const issued = await service.issueHandoff(
      'user-1',
      'sess-web-1',
      { codeChallenge: challenge, clientType: 'ANDROID' },
      { clientType: 'WEB' },
    );

    await expect(
      service.exchangeHandoff(
        { code: issued.code, codeVerifier: verifier },
        { clientType: 'EXTENSION' },
      ),
    ).rejects.toMatchObject({ code: 'AUTH_TOKEN_INVALID' });
  });

  it('rejects exchange if Firebase identity was revoked after Web login', async () => {
    const { service, firebase } = makeFixture('fb-uid-1');
    vi.mocked(firebase.identityStillCurrent).mockResolvedValueOnce(false);
    const issued = await service.issueHandoff(
      'user-1',
      'sess-web-1',
      { codeChallenge: challenge, clientType: 'ANDROID' },
      { clientType: 'WEB' },
    );

    await expect(
      service.exchangeHandoff(
        { code: issued.code, codeVerifier: verifier },
        { clientType: 'ANDROID' },
      ),
    ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
  });
});

describe('AuthService Firebase provider enrollment', () => {
  const now = new Date('2026-12-06T00:00:00Z');
  const identity = {
    uid: 'historical-uid',
    email: 'historical@example.test',
    authenticatedAt: +now / 1000,
    method: 'google.com' as const,
    subject: 'established-subject',
  };
  const owner = {
    id: 'historical-owner',
    status: 'ACTIVE',
    role: 'ADMIN',
    email: identity.email,
    firebaseUid: identity.uid,
    firebaseApprovedMethods: null,
    emailVerifiedAt: now,
    focusAims: [],
    onboardingCompletedAt: now,
  } as unknown as UserRow;
  const client = { clientType: 'WEB' } as const;
  const login = { intent: 'LOGIN', idToken: 'mock' } as const;
  const approved = { 'google.com': identity.subject };

  function fixture() {
    const repository = {
      findUserByFirebaseUid: vi.fn().mockResolvedValue(owner),
      findUserByEmail: vi.fn().mockResolvedValue(undefined),
      enrollFirebaseApprovedMethods: vi.fn().mockResolvedValue({
        ...owner,
        firebaseApprovedMethods: approved,
      }),
      createUser: vi.fn().mockResolvedValue(owner),
      insertAudit: vi.fn(),
      createAuthSession: vi.fn().mockResolvedValue({ id: 'session' }),
      updateLastActiveAt: vi.fn(),
      findPreferences: vi.fn().mockResolvedValue({}),
      listGoalPeriods: vi.fn().mockResolvedValue([]),
    };
    const broker = {
      originalMethodBaseline: vi.fn().mockResolvedValue(approved),
      identityStillCurrent: vi.fn().mockResolvedValue(true),
    };
    const service = new AuthService(
      repository as unknown as AuthRepository,
      {
        signAccessToken: vi.fn().mockReturnValue({ accessToken: 'local-token' }),
      } as unknown as AuthTokenService,
      {} as NotificationsService,
      {} as RealtimeEmitter,
      { now: () => now } as Clock,
      env,
      {} as Redis,
      broker as unknown as FirebaseBroker,
    );
    return { repository, broker, service };
  }

  it('enrolls the established provider and rejects a different, upstream-only method thereafter', async () => {
    const { service, repository, broker } = fixture();
    await expect(service.exchangeFirebase(identity, login, client)).resolves.toMatchObject({
      user: { id: owner.id, role: 'ADMIN' },
    });
    expect(broker.originalMethodBaseline).toHaveBeenCalledWith(identity);
    expect(repository.enrollFirebaseApprovedMethods).toHaveBeenCalledWith(
      owner.id,
      identity.uid,
      identity.email,
      approved,
      now,
    );
    repository.findUserByFirebaseUid.mockResolvedValue({
      ...owner,
      firebaseApprovedMethods: approved,
    });
    await expect(
      service.exchangeFirebase(
        { ...identity, method: 'github.com', subject: 'different' },
        login,
        client,
      ),
    ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
    expect(repository.createAuthSession).toHaveBeenCalledOnce();
  });

  it('does not enroll a historical row from an ambiguous provider baseline', async () => {
    const { service, repository, broker } = fixture();
    broker.originalMethodBaseline.mockRejectedValue(new AppException('AUTH_LINK_CONFLICT'));
    await expect(service.exchangeFirebase(identity, login, client)).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
    });
    expect(repository.enrollFirebaseApprovedMethods).not.toHaveBeenCalled();
    expect(repository.createAuthSession).not.toHaveBeenCalled();
  });

  it('does not overwrite a map enrolled by a concurrent request', async () => {
    const { service, repository } = fixture();
    repository.enrollFirebaseApprovedMethods.mockResolvedValue(undefined);
    repository.findUserByFirebaseUid.mockResolvedValueOnce(owner).mockResolvedValue({
      ...owner,
      firebaseApprovedMethods: { 'github.com': 'other' },
    });
    await expect(service.exchangeFirebase(identity, login, client)).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
    });
    expect(repository.createAuthSession).not.toHaveBeenCalled();
  });

  it('does not create a new Firebase user without a verified provider subject', async () => {
    const { service, repository } = fixture();
    repository.findUserByFirebaseUid.mockResolvedValue(undefined);
    await expect(
      service.exchangeFirebase(
        { uid: identity.uid, email: identity.email, authenticatedAt: identity.authenticatedAt },
        { intent: 'SIGNUP', idToken: 'mock', acceptTerms: true, termsVersion: TERMS_VERSION },
        client,
      ),
    ).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
    expect(repository.createUser).not.toHaveBeenCalled();
  });
});
