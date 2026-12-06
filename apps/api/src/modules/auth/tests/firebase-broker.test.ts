import type Redis from 'ioredis';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../common/clock/clock';
import { parseEnv } from '../../../config/env';
import { FirebaseBroker } from '../firebase-broker';

const provider = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getUser: vi.fn(),
  getUserByProviderUid: vi.fn(),
  updateUser: vi.fn(),
  initializeApp: vi.fn(),
  cert: vi.fn(),
}));

vi.mock('firebase-admin/app', () => ({
  getApps: () => [{ name: 'fokuslah-web-auth-qa-auth-fixture' }],
  initializeApp: provider.initializeApp,
  cert: provider.cert,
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
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const mailboxTarget = {
    uid: 'original',
    email: 'owner@example.test',
    method: 'github.com' as const,
    subject: '12345',
    issuedAt: authTime,
  };
  const mailboxOwner = {
    uid: 'original',
    email: mailboxTarget.email,
    emailVerified: true,
    providerData: [],
  };
  const mailboxBroker = () =>
    new FirebaseBroker(
      { ...env, FEATURE_FIREBASE_MAILBOX_LINKING: true },
      {} as Redis,
      {} as Clock,
    );

  it('does not move a provider already attached to another upstream user', async () => {
    provider.getUser.mockResolvedValue(mailboxOwner);
    provider.getUserByProviderUid.mockResolvedValue({ ...mailboxOwner, uid: 'other' });
    await expect(mailboxBroker().attachMailboxSocial(mailboxTarget)).resolves.toBe(false);
    expect(provider.updateUser).not.toHaveBeenCalled();
  });

  it('preserves the release gate and rejects a stale proof after provider revocation', async () => {
    await expect(broker.attachMailboxSocial(mailboxTarget)).rejects.toMatchObject({
      code: 'FEATURE_DISABLED',
    });
    provider.getUser.mockResolvedValue({
      ...mailboxOwner,
      tokensValidAfterTime: new Date(+authTime + 1000).toISOString(),
    });
    await expect(mailboxBroker().attachMailboxSocial(mailboxTarget)).resolves.toBe(false);
    expect(provider.updateUser).not.toHaveBeenCalled();
  });

  it('attaches only to the original UID and checks the returned subject', async () => {
    provider.getUser.mockResolvedValue(mailboxOwner);
    provider.getUserByProviderUid.mockRejectedValue({ code: 'auth/user-not-found' });
    provider.updateUser.mockResolvedValue({
      ...mailboxOwner,
      providerData: [{ providerId: mailboxTarget.method, uid: mailboxTarget.subject }],
    });
    await expect(mailboxBroker().attachMailboxSocial(mailboxTarget)).resolves.toBe(true);
    expect(provider.updateUser).toHaveBeenCalledWith('original', {
      providerToLink: { providerId: 'github.com', uid: '12345', email: mailboxTarget.email },
    });
  });

  const host = '127.0.0.1:9099';
  const localEmulator = () =>
    new FirebaseBroker(
      {
        ...env,
        FIREBASE_AUTH_PROJECT_ID: 'demo-fokuslah',
        FIREBASE_AUTH_EMULATOR_HOST: host,
        FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64: undefined,
        FEATURE_FIREBASE_GITHUB_EMAIL_PROOF: true,
      },
      {} as Redis,
      {} as Clock,
    );

  it('creates a project-only emulator Admin app and checks revocation', async () => {
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', host);
    provider.verifyIdToken.mockResolvedValue(claims(true, 'password'));
    await expect(localEmulator().verify('fixture')).resolves.toMatchObject({ uid: 'fixture-uid' });
    expect(provider.initializeApp).toHaveBeenCalledWith(
      { projectId: 'demo-fokuslah' },
      'fokuslah-web-auth-emulator-demo-fokuslah',
    );
    expect(provider.cert).not.toHaveBeenCalled();
    expect(provider.verifyIdToken).toHaveBeenCalledWith('fixture', true);
  });

  it('refuses an SDK host that disagrees with validated config', async () => {
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', 'localhost:9999');
    await expect(localEmulator().verify('fixture')).rejects.toMatchObject({
      code: 'FEATURE_DISABLED',
    });
    await expect(broker.verify('fixture')).rejects.toMatchObject({ code: 'FEATURE_DISABLED' });
    expect(provider.initializeApp).not.toHaveBeenCalled();
    expect(provider.verifyIdToken).not.toHaveBeenCalled();
  });

  it('keeps GitHub email proof offline and rejects an unverified emulator email', async () => {
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', host);
    const fetchGitHub = vi.fn();
    vi.stubGlobal('fetch', fetchGitHub);
    provider.verifyIdToken.mockResolvedValue(claims(false, 'github.com'));
    await expect(localEmulator().verify('fixture', 'github-fixture')).rejects.toMatchObject({
      code: 'AUTH_EMAIL_NOT_VERIFIED',
    });
    expect(fetchGitHub).not.toHaveBeenCalled();
  });

  it.each(['password', 'google.com', 'github.com'])('checks revocation for %s', async (method) => {
    provider.verifyIdToken.mockResolvedValue({
      ...claims(true, method),
      firebase: { sign_in_provider: method, identities: { [method]: ['fixture-subject'] } },
    });
    await expect(broker.verify('fixture-token')).resolves.toEqual({
      uid: 'fixture-uid',
      email: 'test@example.test',
      authenticatedAt: +authTime / 1000,
      method,
      subject: method === 'password' ? 'fixture-uid' : 'fixture-subject',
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

  function githubClaims() {
    return {
      ...claims(false, 'github.com'),
      firebase: { sign_in_provider: 'github.com', identities: { 'github.com': ['42'] } },
    };
  }

  function response(value: unknown) {
    return new Response(JSON.stringify(value), { status: 200 });
  }

  const primary = {
    email: 'test@example.test',
    primary: true,
    verified: true,
    visibility: 'private',
  };

  it.each([undefined, '42+student@users.noreply.github.com'])(
    'fails closed for a missing or no-reply GitHub address (%s)',
    async (email) => {
      provider.verifyIdToken.mockResolvedValue({ ...claims(true, 'github.com'), email });
      const fetchGitHub = vi.fn();
      vi.stubGlobal('fetch', fetchGitHub);
      await expect(broker.verify('fixture-id', 'fixture-github-token')).rejects.toMatchObject({
        code: 'AUTH_EMAIL_NOT_VERIFIED',
      });
      expect(fetchGitHub).not.toHaveBeenCalled();
    },
  );

  it('accepts GitHub proof only for the signed-in GitHub identity and matching verified primary email', async () => {
    const github = new FirebaseBroker(
      { ...env, FEATURE_FIREBASE_GITHUB_EMAIL_PROOF: true },
      {} as Redis,
      {} as Clock,
    );
    provider.verifyIdToken.mockResolvedValue(githubClaims());
    const fetchGitHub = vi
      .fn()
      .mockResolvedValueOnce(response({ id: 42 }))
      .mockResolvedValueOnce(response([primary]));
    vi.stubGlobal('fetch', fetchGitHub);
    await expect(github.verify('fixture-id', 'fixture-github-token')).resolves.toEqual({
      uid: 'fixture-uid',
      email: 'test@example.test',
      authenticatedAt: +authTime / 1000,
      method: 'github.com',
      subject: '42',
    });
    expect(provider.verifyIdToken).toHaveBeenCalledWith('fixture-id', true);
    expect(fetchGitHub.mock.calls.map(([url]) => url)).toEqual([
      'https://api.github.com/user',
      'https://api.github.com/user/emails?per_page=100',
    ]);
    expect(fetchGitHub).toHaveBeenNthCalledWith(
      1,
      'https://api.github.com/user',
      expect.objectContaining({ redirect: 'error' }),
    );
  });

  it.each([
    ['wrong GitHub identity', 99, [primary]],
    ['unverified primary email', 42, [{ ...primary, verified: false }]],
    ['verified secondary email', 42, [{ ...primary, primary: false }]],
    ['different primary email', 42, [{ ...primary, email: 'other@example.test' }]],
    ['ambiguous primary email', 42, [primary, primary]],
  ])('falls back to email verification for %s', async (_reason, id, emails) => {
    const github = new FirebaseBroker(
      { ...env, FEATURE_FIREBASE_GITHUB_EMAIL_PROOF: true },
      {} as Redis,
      {} as Clock,
    );
    provider.verifyIdToken.mockResolvedValue(githubClaims());
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(response({ id })).mockResolvedValueOnce(response(emails)),
    );
    await expect(github.verify('fixture-id', 'fixture-github-token')).rejects.toMatchObject({
      code: 'AUTH_EMAIL_NOT_VERIFIED',
    });
  });

  it.each([
    ['feature disabled', false, githubClaims(), 'fixture-github-token'],
    ['missing proof', true, githubClaims(), undefined],
    ['wrong provider', true, claims(false, 'google.com'), 'fixture-github-token'],
  ])('does not call GitHub when %s', async (_reason, enabled, tokenClaims, accessToken) => {
    const github = new FirebaseBroker(
      { ...env, FEATURE_FIREBASE_GITHUB_EMAIL_PROOF: enabled },
      {} as Redis,
      {} as Clock,
    );
    provider.verifyIdToken.mockResolvedValue(tokenClaims);
    const fetchGitHub = vi.fn();
    vi.stubGlobal('fetch', fetchGitHub);
    await expect(github.verify('fixture-id', accessToken)).rejects.toMatchObject({
      code: 'AUTH_EMAIL_NOT_VERIFIED',
    });
    expect(fetchGitHub).not.toHaveBeenCalled();
  });

  it('requires verified GitHub primary proof for linking even when Firebase email is verified', async () => {
    const github = new FirebaseBroker(
      { ...env, FEATURE_FIREBASE_GITHUB_EMAIL_PROOF: true },
      {} as Redis,
      {} as Clock,
    );
    provider.verifyIdToken.mockResolvedValue({ ...githubClaims(), email_verified: true });
    provider.getUser.mockResolvedValue({
      email: primary.email,
      providerData: [{ providerId: 'github.com', uid: '42', email: primary.email }],
    });
    const fetchGitHub = vi
      .fn()
      .mockResolvedValueOnce(response({ id: 42 }))
      .mockResolvedValueOnce(response([primary]));
    vi.stubGlobal('fetch', fetchGitHub);
    await expect(github.verifyLink('fixture-id')).rejects.toMatchObject({
      code: 'AUTH_EMAIL_NOT_VERIFIED',
    });
    expect(provider.getUser).not.toHaveBeenCalled();
    await expect(github.verifyLink('fixture-id', 'fixture-github-token')).resolves.toMatchObject({
      method: 'github.com',
      subject: '42',
      email: primary.email,
    });
    expect(fetchGitHub).toHaveBeenCalledTimes(2);
  });

  it('does not enroll an existing UID whose original provider list is ambiguous', async () => {
    provider.getUser.mockResolvedValue({
      email: primary.email,
      providerData: [
        { providerId: 'google.com', uid: 'old-google', email: primary.email },
        { providerId: 'github.com', uid: '42', email: primary.email },
      ],
    });
    await expect(
      broker.originalMethodBaseline({
        uid: 'fixture-uid',
        method: 'google.com',
        subject: 'old-google',
        email: primary.email,
        authenticatedAt: +authTime / 1000,
      }),
    ).rejects.toMatchObject({ code: 'AUTH_LINK_CONFLICT' });
  });

  it('preserves the fallback when GitHub is unavailable', async () => {
    const github = new FirebaseBroker(
      { ...env, FEATURE_FIREBASE_GITHUB_EMAIL_PROOF: true },
      {} as Redis,
      {} as Clock,
    );
    provider.verifyIdToken.mockResolvedValue(githubClaims());
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('fixture unavailable')));
    await expect(github.verify('fixture-id', 'fixture-github-token')).rejects.toMatchObject({
      code: 'AUTH_EMAIL_NOT_VERIFIED',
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
