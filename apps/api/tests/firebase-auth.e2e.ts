import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { getStorageToken, type ThrottlerStorage } from '@nestjs/throttler';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { users, type Database } from '@fokuslah/db';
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
  const sample = (address = email()) => ({
    uid: randomUUID(),
    email: address,
    authenticatedAt: Math.floor(+clock.now() / 1000),
  });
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
    vi.restoreAllMocks();
    await cleanup();
    clock.setNow(start);
  });
  afterAll(async () => app?.close());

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
    const created = await http
      .post('/api/v1/auth/register')
      .send({ ...legacy, email: user.email })
      .expect(201);
    const id = created.body.user.id as string;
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
