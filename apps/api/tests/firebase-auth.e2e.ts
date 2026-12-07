import { seedPendingPasswordAccount } from './fixtures/legacy-password-account';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { getStorageToken, type ThrottlerStorage } from '@nestjs/throttler';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { users, userPreferences, type Database } from '@fokuslah/db';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { ACCOUNT_DELETION_GRACE_DAYS, TERMS_VERSION } from '@fokuslah/shared';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { AppException } from '../src/common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../src/config/env';
import { configureHttp } from '../src/http';
import { DB } from '../src/infrastructure/database/database.module';
import { FirebaseBroker } from '../src/modules/auth/firebase-broker';
import { AccountRepository } from '../src/modules/account/account.repository';

describe('AC-AUTH-12: Firebase Web broker with mock provider', () => {
  let app: NestExpressApplication;
  let env: ApiEnv;
  let broker: FirebaseBroker;
  let http: ReturnType<typeof request>;
  let db: Database;
  let ip = 1;
  const start = new Date('2026-12-04T00:00:00Z');
  const clock = new FakeClock(start);
  const owners = new Set<string>();
  const email = () => `broker-${randomUUID()}@example.test`;
  const sample = (address = email()) => {
    const uid = randomUUID();
    return {
      uid,
      email: address,
      authenticatedAt: Math.floor(+clock.now() / 1000),
      method: 'google.com' as const,
      subject: uid,
    };
  };
  const legacy = {
    displayName: 'Legacy account',
    password: 'focus1234',
    acceptTerms: true,
    termsVersion: TERMS_VERSION,
  };
  const exchange = (body: object, headers?: Record<string, string>) =>
    http
      .post('/api/v1/auth/firebase')
      .set('Origin', env.WEB_APP_URL)
      .set('X-Client-Type', 'WEB')
      .set(headers ?? {})
      .send(body);
  const signup = () => ({
    intent: 'SIGNUP',
    idToken: 'mock-id-token',
    displayName: 'Broker owner',
    acceptTerms: true,
    termsVersion: TERMS_VERSION,
  });
  const auth = (token: string) => ({ Authorization: 'Bearer ' + token, Origin: env.WEB_APP_URL });
  const login = () => ({ intent: 'LOGIN', idToken: 'mock-id-token' });
  const cleanup = async () => {
    for (const owner of owners) await db.delete(users).where(eq(users.id, owner));
    owners.clear();
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = module.createNestApplication<NestExpressApplication>({ logger: false });
    configureHttp(app);
    app.use((req: Request, _res: Response, next: NextFunction) => {
      const testIp = `198.18.110.${ip++}`;
      Object.defineProperty(req, 'ip', { get: () => testIp });
      next();
    });
    await app.init();
    env = app.get(API_ENV);
    broker = app.get(FirebaseBroker);
    db = app.get(DB);
    http = request(app.getHttpServer());
  });
  beforeEach(() => {
    vi.spyOn(broker, 'identityStillCurrent').mockResolvedValue(true);
  });
  afterEach(async () => {
    env.FEATURE_FIREBASE_AUTH = false;
    env.FEATURE_FIREBASE_ACCOUNT_LINKING = false;
    vi.restoreAllMocks();
    await cleanup();
    clock.setNow(start);
  });
  afterAll(async () => app?.close());

  it('AC-AUTH-13: links GitHub only after original password proof and keeps the legacy ADMIN and companion sessions', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    env.FEATURE_FIREBASE_ACCOUNT_LINKING = true;
    const address = email();
    const ownerId = randomUUID();
    owners.add(ownerId);
    const { hash } = await import('bcrypt');
    const passwordHash = await hash(legacy.password, 4);
    await db.insert(users).values({
      id: ownerId,
      email: address,
      role: 'ADMIN',
      status: 'ACTIVE',
      passwordHash,
      displayName: 'Original Admin',
      termsVersion: TERMS_VERSION,
      termsAcceptedAt: clock.now(),
      emailVerifiedAt: clock.now(),
      onboardingCompletedAt: clock.now(),
    });
    await db.insert(userPreferences).values({
      userId: ownerId,
      timezone: 'Asia/Kuala_Lumpur',
      notificationSettings: DEFAULT_PREFERENCES.notificationSettings,
      focusDefaults: DEFAULT_PREFERENCES.focusDefaults,
      monitoringDefaults: DEFAULT_PREFERENCES.monitoringDefaults,
      hydration: DEFAULT_PREFERENCES.hydration,
      ambience: DEFAULT_PREFERENCES.ambience,
      planning: DEFAULT_PREFERENCES.planning,
    });
    const legacySignIn = (type: 'WEB' | 'ANDROID' = 'WEB') =>
      http
        .post('/api/v1/auth/login')
        .set('X-Client-Type', type)
        .send({ email: address, password: legacy.password });
    const oldSession = await legacySignIn().expect(200);
    const android = await legacySignIn('ANDROID').expect(200);
    expect(oldSession.body.user).toMatchObject({ id: ownerId, role: 'ADMIN' });
    const headers = { ...auth(oldSession.body.accessToken as string), 'X-Client-Type': 'WEB' };
    const methods = await http
      .post('/api/v1/auth/firebase/linking/methods')
      .set(headers)
      .expect(200);
    expect(methods.body).toMatchObject({ currentMethod: 'password', canUseSessionProof: true });
    await http
      .post('/api/v1/auth/firebase/linking/start')
      .set(headers)
      .send({ method: 'github.com', original: { kind: 'SESSION' } })
      .expect(201);
    clock.setNow(new Date(start.getTime() + 6 * 60 * 1000));
    await http
      .post('/api/v1/auth/firebase/linking/start')
      .set(headers)
      .send({ method: 'github.com', original: { kind: 'SESSION' } })
      .expect(401);
    clock.setNow(start);
    const begin = (password: string) =>
      http
        .post('/api/v1/auth/firebase/linking/start')
        .set(headers)
        .send({ method: 'github.com', original: { kind: 'LEGACY', password } });
    const complete = (attempt: string, headersForCall = headers) =>
      http
        .post('/api/v1/auth/firebase/linking/complete')
        .set(headersForCall)
        .send({ attempt, idToken: 'github-proof' });
    const github = { ...sample(address), method: 'github.com' as const, subject: '123456' };
    const verify = vi.spyOn(broker, 'verify').mockResolvedValue(github);
    const linkProof = vi.spyOn(broker, 'verifyLink').mockResolvedValue(github);
    await exchange(login()).expect(409);
    await begin('wrong-password').expect(401);
    expect(linkProof).not.toHaveBeenCalled();
    const {
      body: { attempt },
    } = await begin(legacy.password).expect(201);
    const second = await legacySignIn().expect(200);
    await complete(attempt, {
      ...headers,
      Authorization: 'Bearer ' + second.body.accessToken,
    }).expect(410);
    linkProof.mockResolvedValueOnce({ ...github, email: email() });
    await complete(attempt).expect(401);
    await complete(attempt).expect(204);
    await complete(attempt).expect(410);
    expect((await db.select().from(users).where(eq(users.id, ownerId)))[0]).toMatchObject({
      id: ownerId,
      role: 'ADMIN',
      passwordHash,
      firebaseUid: github.uid,
      firebaseApprovedMethods: { 'github.com': github.subject },
    });
    const linked = await exchange(login()).expect(200);
    expect(linked.body.user).toMatchObject({
      id: ownerId,
      role: 'ADMIN',
      firebaseSignIn: true,
      legacyPasswordSignIn: true,
    });
    await http
      .post('/api/v1/auth/refresh')
      .set('X-Client-Type', 'ANDROID')
      .send({ refreshToken: android.body.refreshToken })
      .expect(200);
    expect((await legacySignIn().expect(200)).body.user).toMatchObject({
      id: ownerId,
      role: 'ADMIN',
    });
    // An upstream-only provider (or a different provider subject) still cannot sign in.
    verify.mockResolvedValueOnce({ ...github, method: 'google.com', subject: 'new-google' });
    await exchange(login()).expect(401);
    verify.mockResolvedValueOnce({ ...github, subject: 'different-github' });
    await exchange(login()).expect(401);
    env.FEATURE_FIREBASE_ACCOUNT_LINKING = false;
    await begin(legacy.password).expect(404);
    expect((await exchange(login()).expect(200)).body.user.id).toBe(ownerId);
  });

  it('AC-AUTH-13: freezes the original method, rejects unapproved sign-in before completion and preserves it after a second link', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    env.FEATURE_FIREBASE_ACCOUNT_LINKING = true;
    const original = { ...sample(), method: 'google.com' as const, subject: 'original-google' };
    const github = { ...original, method: 'github.com' as const, subject: '123456' };
    const verify = vi.spyOn(broker, 'verify').mockResolvedValue(original);
    const ownership = vi.spyOn(broker, 'verifyLink').mockResolvedValue(original);
    vi.spyOn(broker, 'originalMethodBaseline').mockResolvedValue({
      'google.com': original.subject,
    });
    const owner = await exchange(signup()).expect(200);
    const id = owner.body.user.id as string;
    owners.add(id);
    const headers = { ...auth(owner.body.accessToken as string), 'X-Client-Type': 'WEB' };
    const begin = () =>
      http
        .post('/api/v1/auth/firebase/linking/start')
        .set(headers)
        .send({ method: 'github.com', original: { kind: 'FIREBASE', idToken: 'original-proof' } });
    const complete = (attempt: string) =>
      http
        .post('/api/v1/auth/firebase/linking/complete')
        .set(headers)
        .send({ attempt, idToken: 'github-proof' });

    const expired = (await begin().expect(201)).body.attempt as string;
    verify.mockResolvedValueOnce(github);
    await exchange(login()).expect(401);
    expect((await exchange(login()).expect(200)).body.user.id).toBe(id);
    clock.setNow(new Date(clock.now().getTime() + 301_000));
    ownership.mockResolvedValueOnce({
      ...github,
      authenticatedAt: Math.floor(+clock.now() / 1000),
    });
    await complete(expired).expect(410);
    ownership.mockResolvedValue({ ...original, authenticatedAt: Math.floor(+clock.now() / 1000) });
    const fresh = (await begin().expect(201)).body.attempt as string;
    ownership.mockResolvedValueOnce({
      ...github,
      authenticatedAt: Math.floor(+clock.now() / 1000),
    });
    await complete(fresh).expect(204);
    expect((await db.select().from(users).where(eq(users.id, id)))[0]).toMatchObject({
      firebaseUid: original.uid,
      firebaseApprovedMethods: { 'google.com': original.subject, 'github.com': github.subject },
    });
    verify.mockResolvedValueOnce(github);
    expect((await exchange(login()).expect(200)).body.user.id).toBe(id);
    expect((await exchange(login()).expect(200)).body.user.id).toBe(id);
  });

  it('rejects disabled, foreign-origin, non-Web and unverified exchange', async () => {
    await exchange(login()).expect(404);
    env.FEATURE_FIREBASE_AUTH = true;
    await exchange(login(), { Origin: 'https://other.example.test' }).expect(403);
    await exchange(login(), { 'X-Client-Type': 'EXTENSION' }).expect(403);
    vi.spyOn(broker, 'verify').mockRejectedValue(new AppException('AUTH_EMAIL_NOT_VERIFIED'));
    const unverified = await exchange(signup()).expect(403);
    expect(unverified.body.error.code).toBe('AUTH_EMAIL_NOT_VERIFIED');
    expect(unverified.headers['set-cookie']).toBeUndefined();
  });

  it('gates all disabled Firebase routes before authorization, validation and throttling', async () => {
    const storage = app.get<ThrottlerStorage>(getStorageToken());
    const increment = vi.spyOn(storage, 'increment');
    const responses = [
      await exchange({}, { Origin: 'https://other.example.test' }),
      await http.post('/api/v1/auth/firebase/deletion-proof').send({}),
      await http.post('/api/v1/users/me/deletion/firebase').send({}),
    ];
    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('FEATURE_DISABLED');
    }
    expect(increment).not.toHaveBeenCalled();

    await http
      .post('/api/v1/auth/login')
      .send({ email: email(), password: legacy.password })
      .expect(401);
    expect(increment.mock.calls.some(([, , , , name]) => name === 'login-ip')).toBe(true);
  });

  it('keys enabled Firebase exchange and explicit signup separately from legacy login', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    vi.spyOn(broker, 'verify').mockRejectedValue(new AppException('AUTH_INVALID_CREDENTIALS'));
    const increment = vi.spyOn(app.get<ThrottlerStorage>(getStorageToken()), 'increment');
    await exchange(login()).expect(401);
    await exchange(signup()).expect(401);
    const names = increment.mock.calls.map(([, , , , name]) => name);
    expect(names.filter((name) => name === 'firebase-ip')).toHaveLength(2);
    expect(names.filter((name) => name === 'firebase-signup-ip')).toHaveLength(1);
    expect(names).not.toContain('login-ip');
    expect(names).not.toContain('login-ip-email');
  });

  it('requires explicit signup with current Terms and issues Web-only app sessions', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    const user = sample();
    const verify = vi.spyOn(broker, 'verify').mockResolvedValue(user);
    await exchange(login()).expect(409);
    const obsolete = await exchange({ ...signup(), termsVersion: '2020-01-01' }).expect(400);
    expect(obsolete.body.error.code).toBe('AUTH_TERMS_OUTDATED');
    await exchange({ ...signup(), acceptTerms: false }).expect(400);
    const signed = await exchange(signup()).expect(200);
    const id = signed.body.user.id as string;
    owners.add(id);
    expect(verify).toHaveBeenCalledWith('mock-id-token', undefined);
    expect(signed.body).not.toHaveProperty('refreshToken');
    expect(signed.body.user).toMatchObject({
      id,
      status: 'ACTIVE',
      emailVerified: true,
      firebaseSignIn: true,
    });
    expect(signed.body.user).not.toHaveProperty('firebaseUid');
    expect(signed.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/^fk_rt=.*HttpOnly/)]),
    );
    expect((await db.select().from(users).where(eq(users.id, id)))[0]).toMatchObject({
      firebaseUid: user.uid,
      passwordHash: null,
      termsVersion: TERMS_VERSION,
    });
    expect((await exchange(login()).expect(200)).body.user.id).toBe(id);
    await http
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'ANDROID')
      .send({ email: user.email, password: legacy.password })
      .expect(401);
    await http
      .post('/api/v1/auth/register')
      .send({ ...legacy, email: email() })
      .expect(404);
  });

  it('CR-0046: verified Firebase password credentials cannot create an app account', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    const identity = { ...sample(), method: 'password' as const };
    vi.spyOn(broker, 'verify').mockResolvedValue(identity);
    await exchange(signup()).expect(401);
    expect(await db.select().from(users).where(eq(users.firebaseUid, identity.uid))).toEqual([]);
  });

  it('CR-0030: retains the name requirement across sign-in until the owner saves a valid name', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    const identity = sample();
    vi.spyOn(broker, 'verify').mockResolvedValue(identity);
    const signed = await exchange({
      ...signup(),
      displayName: undefined,
    }).expect(200);
    const id = signed.body.user.id as string;
    owners.add(id);
    expect(signed.body.user.onboarding).toMatchObject({ displayNameRequired: true });
    expect(signed.body.user.displayName).not.toContain(identity.email.split('@')[0]);

    const resume = await exchange(login()).expect(200);
    expect(resume.body.user.id).toBe(id);
    expect(resume.body.user.onboarding.displayNameRequired).toBe(true);
    const headers = auth(resume.body.accessToken);
    await http
      .patch('/api/v1/users/me/onboarding')
      .set(headers)
      .send({ step: 'FIRST_SESSION' })
      .expect(400);
    await http.patch('/api/v1/users/me').set(headers).send({ displayName: '  ' }).expect(400);
    const saved = await http
      .patch('/api/v1/users/me')
      .set(headers)
      .send({ displayName: '  Local Student  ' })
      .expect(200);
    expect(saved.body.displayName).toBe('Local Student');
    expect(saved.body.onboarding).not.toHaveProperty('displayNameRequired');
    const again = await exchange(login()).expect(200);
    expect(again.body.user.onboarding).not.toHaveProperty('displayNameRequired');
    expect(again.body.user.displayName).toBe('Local Student');
  });

  it('requires a first-party Web cookie even during rotation grace and invalidates reset sessions', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    const user = sample();
    vi.spyOn(broker, 'verify').mockResolvedValue(user);
    const signed = await exchange(signup()).expect(200);
    owners.add(signed.body.user.id as string);
    const header = signed.headers['set-cookie'] as unknown as string[];
    const cookie = header.find((entry) => entry.startsWith('fk_rt='))?.split(';')[0];
    if (!cookie) throw new Error('Missing Web refresh cookie');
    const refresh = (client = 'WEB', origin = env.WEB_APP_URL) =>
      http
        .post('/api/v1/auth/refresh')
        .set({ 'X-Client-Type': client, Origin: origin, Cookie: cookie })
        .send({});
    await refresh('EXTENSION').expect(401);
    await refresh('WEB', 'https://foreign.example.test').expect(401);
    const rotated = await refresh().expect(200);
    expect(rotated.body).not.toHaveProperty('refreshToken');
    await refresh('EXTENSION').expect(401);
    await http
      .post('/api/v1/auth/refresh')
      .set('Origin', env.WEB_APP_URL)
      .send({ refreshToken: cookie.slice('fk_rt='.length) })
      .expect(401);
    expect((await refresh().expect(200)).body.accessToken).toBe(rotated.body.accessToken);
    vi.mocked(broker.identityStillCurrent).mockResolvedValue(false);
    await refresh().expect(401);
    expect(broker.identityStillCurrent).toHaveBeenLastCalledWith(
      user.uid,
      new Date(user.authenticatedAt * 1000),
    );
  });

  it('rejects signup when identity vanished after initial verification', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    const user = sample();
    vi.spyOn(broker, 'verify').mockResolvedValue(user);
    vi.mocked(broker.identityStillCurrent).mockResolvedValue(false);
    await exchange(signup()).expect(401);
    expect(await db.select().from(users).where(eq(users.firebaseUid, user.uid))).toEqual([]);
  });

  it('does not link a matching legacy email; original password login still works', async () => {
    const user = sample();
    const created = await seedPendingPasswordAccount(app, {
      email: user.email,
      displayName: legacy.displayName,
      password: legacy.password,
    });
    const id = created.id;
    owners.add(id);
    env.FEATURE_FIREBASE_AUTH = true;
    vi.spyOn(broker, 'verify').mockResolvedValue(user);
    const conflict = await exchange(signup()).expect(409);
    expect(conflict.body.error.code).toBe('AUTH_EMAIL_TAKEN');
    const row = (await db.select().from(users).where(eq(users.id, id)))[0];
    expect(row).toMatchObject({ firebaseUid: null, status: 'PENDING_VERIFICATION' });
    const old = await http
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'EXTENSION')
      .send({ email: user.email, password: legacy.password })
      .expect(200);
    expect(old.body.refreshToken).toEqual(expect.any(String));
  });

  it('requires recent matching identity and a one-use proof for the initiating session', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    const user = sample();
    const verify = vi.spyOn(broker, 'verify').mockResolvedValue(user);
    const first = await exchange(signup()).expect(200);
    const owner = first.body.user.id as string;
    const firstToken = first.body.accessToken as string;
    owners.add(owner);
    const otherToken = (await exchange(login()).expect(200)).body.accessToken as string;
    const issue = () =>
      http
        .post('/api/v1/auth/firebase/deletion-proof')
        .set(auth(firstToken))
        .send({ idToken: 'reauth-token' });
    verify.mockResolvedValueOnce(sample());
    await issue().expect(401);
    verify.mockResolvedValueOnce({ ...user, authenticatedAt: user.authenticatedAt - 600 });
    await issue().expect(401);
    const { proof } = (await issue().expect(201)).body as { proof: string };
    const remove = (token: string) =>
      http.post('/api/v1/users/me/deletion/firebase').set(auth(token)).send({ proof });
    await remove(otherToken).expect(401);
    await http
      .post('/api/v1/users/me/deletion')
      .set(auth(firstToken))
      .send({ password: legacy.password })
      .expect(401);
    const pending = await remove(firstToken).expect(202);
    expect(pending.body.status).toBe('PENDING_DELETION');
    await http.delete('/api/v1/users/me/deletion').set(auth(firstToken)).expect(200);
    await remove(firstToken).expect(401);
  });

  it('retains a pending identity until provider deletion succeeds at final purge', async () => {
    env.FEATURE_FIREBASE_AUTH = true;
    const user = sample();
    vi.spyOn(broker, 'verify').mockResolvedValue(user);
    const signed = await exchange(signup()).expect(200);
    const id = signed.body.user.id as string;
    owners.add(id);
    const repository = app.get(AccountRepository);
    const removeIdentity = vi
      .fn()
      .mockRejectedValueOnce(new Error('mock provider unavailable'))
      .mockResolvedValue(undefined);
    await repository.setStatus(id, 'PENDING_DELETION', clock.now());
    expect(await repository.purgeIfDue(id, clock.now(), removeIdentity)).toBe(false);
    expect(removeIdentity).not.toHaveBeenCalled();
    clock.advance((ACCOUNT_DELETION_GRACE_DAYS + 1) * 86_400_000);
    expect(await repository.cancelDeletionWithinGrace(id, clock.now())).toBe(false);
    await expect(repository.purgeIfDue(id, clock.now(), removeIdentity)).rejects.toThrow(
      'mock provider unavailable',
    );
    expect(await repository.findUser(id)).toMatchObject({
      firebaseUid: user.uid,
      status: 'PENDING_DELETION',
    });
    expect(await repository.purgeIfDue(id, clock.now(), removeIdentity)).toBe(true);
    expect(removeIdentity).toHaveBeenLastCalledWith(user.uid);
    expect(await repository.findUser(id)).toBeUndefined();
  });

  it.each(['logout', 'session revocation'])(
    'rejects deletion issuance and consumption after %s',
    async (kind) => {
      env.FEATURE_FIREBASE_AUTH = true;
      const user = sample();
      vi.spyOn(broker, 'verify').mockResolvedValue(user);
      const signed = await exchange(signup()).expect(200);
      const owner = signed.body.user.id as string;
      const token = signed.body.accessToken as string;
      owners.add(owner);
      const issue = () =>
        http
          .post('/api/v1/auth/firebase/deletion-proof')
          .set(auth(token))
          .send({ idToken: 'reauth-token' });
      const { proof } = (await issue().expect(201)).body as { proof: string };
      if (kind === 'logout') {
        await http.post('/api/v1/auth/logout').set(auth(token)).expect(204);
      } else {
        const other = (await exchange(login()).expect(200)).body.accessToken as string;
        const { body } = await http.get('/api/v1/auth/sessions').set(auth(token)).expect(200);
        const current = (body as { current: boolean; id: string }[]).find(
          (session) => session.current,
        );
        if (!current) throw new Error('Missing initiating session');
        await http.delete(`/api/v1/auth/sessions/${current.id}`).set(auth(other)).expect(204);
      }
      await issue().expect(401);
      await http
        .post('/api/v1/users/me/deletion/firebase')
        .set(auth(token))
        .send({ proof })
        .expect(401);
      expect(await app.get(AccountRepository).findUser(owner)).toMatchObject({ status: 'ACTIVE' });
    },
  );
});
