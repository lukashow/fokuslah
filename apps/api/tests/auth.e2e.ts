import { seedPendingPasswordAccount } from './fixtures/legacy-password-account';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { createDb, users } from '@fokuslah/db';
import { eq } from 'drizzle-orm';
import { AppModule } from '../src/app.module';
import { API_ENV, type ApiEnv } from '../src/config/env';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import { AUTH_REFRESH_REUSE_GRACE_SECONDS, AUTH_REGISTER_IP_PER_HOUR } from '@fokuslah/shared';
import { MailpitClient } from './fixtures/mailpit';
/**
 * M1-01 auth e2e: exercises the real module graph against the migrated test
 * database, Redis 15 and Mailpit. One fixture is shared by all tests to keep
 * runtime sane; unique emails isolate users per test. A mutable client-IP
 * override lets rate-limit tests claim fresh IP budgets without touching the
 * real socket address (req.ip) other tests share.
 */
describe('M1-01 auth', () => {
  let app: NestExpressApplication;
  let clock: FakeClock;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clientIp = '192.0.2.1';
  const web = { 'x-client-type': 'WEB' };

  const uniqueEmail = () => `m1-01-${randomUUID()}@example.test`;

  const cookieOf = (response: request.Response): string | undefined =>
    (response.headers['set-cookie'] as unknown as string[])
      .find((cookie) => cookie.startsWith('fk_rt='))
      ?.split(';')[0];

  beforeAll(async () => {
    clock = new FakeClock(new Date('2026-01-01T00:00:00Z'));
    const module = await NestTest.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = module.createNestApplication<NestExpressApplication>({ logger: false });
    configureHttp(app);
    // The per-route auth throttlers key by req.ip; tests claim isolated IPs.
    // req.ip is a getter, so redefine it (the test server owns the request).
    app.use((req: Request, _res: Response, next: NextFunction) => {
      Object.defineProperty(req, 'ip', { get: () => clientIp });
      next();
    });
    await app.init();
    http = request(app.getHttpServer());
    mailpit = new MailpitClient(process.env.MAILPIT_URL_TEST);
  });

  afterAll(async () => {
    await app?.close();
  });

  let seedIpCounter = 0;
  const seedPending = (email = uniqueEmail(), password = 'focus1234') => {
    clientIp = `192.0.2.${(seedIpCounter = (seedIpCounter % 250) + 1)}`;
    return seedPendingPasswordAccount(app, { email, displayName: 'E2E User', password });
  };
  const seedAndSignIn = async (email = uniqueEmail(), password = 'focus1234') => {
    await seedPending(email, password);
    return http.post('/api/v1/auth/login').set(web).send({ email, password }).expect(200);
  };
  const retiredRegister = (email: string, termsVersion = '2026-11-01') =>
    http.post('/api/v1/auth/register').set(web).send({
      email,
      displayName: 'E2E User',
      password: 'focus1234',
      acceptTerms: true,
      termsVersion,
    });

  const extractToken = (raw: string, path: string): string => {
    // Mailpit serves quoted-printable: strip soft line breaks (=, =\r\n or =\n)
    // and decode =3D before matching, so a long token split across wrapped
    // lines is reassembled correctly.
    const decoded = raw.replace(/=\r?\n/g, '').replace(/=3D/gi, '=');
    const match = decoded.match(new RegExp(`${path}\\?token=([A-Za-z0-9_-]+)`));
    if (!match) throw new Error(`No token found in email at ${path}`);
    return match[1]!;
  };

  const verificationTokenFromMail = async (
    email: string,
    /** Poll until this many messages exist (a resend adds a second one). */
    minMessages = 1,
  ): Promise<string> => {
    for (let attempt = 0; attempt < 20; attempt++) {
      const ids = await mailpit.messageIds(email);
      if (ids.length >= minMessages) {
        // Mailpit search results are newest-first.
        const raw = await mailpit.readRaw(ids[0]!);
        return extractToken(raw, '/en/verify-email');
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error('Verification email never arrived');
  };

  /** The first (oldest) verification token mailed to an address. */
  const firstVerificationTokenFromMail = async (email: string): Promise<string> => {
    const ids = await mailpit.messageIds(email);
    if (ids.length === 0) throw new Error('Verification email never arrived');
    const raw = await mailpit.readRaw(ids[ids.length - 1]!);
    return extractToken(raw, '/en/verify-email');
  };

  it('existing pending account password login sets Web cookies and preserves verification mail', async () => {
    const email = uniqueEmail();
    const response = await seedAndSignIn(email);
    expect(response.body).toMatchObject({
      accessToken: expect.any(String),
      user: { email, status: 'PENDING_VERIFICATION', emailVerified: false },
    });
    expect(response.body).not.toHaveProperty('refreshToken');
    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((cookie) => cookie.startsWith('fk_rt='))).toBe(true);
    expect(cookies.some((cookie) => cookie.startsWith('fk_auth=1; Path=/'))).toBe(true);
    expect(await verificationTokenFromMail(email)).toBeTruthy();
  });

  it('CR-0046: the retired registration route does not disclose whether the email exists', async () => {
    const existing = uniqueEmail();
    await seedPending(existing);
    for (const address of [uniqueEmail(), existing.toUpperCase()]) {
      const response = await retiredRegister(address).expect(404);
      expect(response.body.error.code).toBe('FEATURE_DISABLED');
      expect(response.headers['set-cookie']).toBeUndefined();
    }
  });

  it('CR-0046: concurrent retired registration calls create no account or verification mail', async () => {
    const email = uniqueEmail();
    const [a, b] = await Promise.all([retiredRegister(email), retiredRegister(email)]);
    expect([a.status, b.status]).toEqual([404, 404]);
    await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'focus1234' })
      .expect(401);
    expect(await mailpit.messageIds(email)).toEqual([]);
  });

  it('FR-AUTH-08: unknown x-client-type headers are rejected with 400 VALIDATION_FAILED', async () => {
    clientIp = '192.0.2.251';
    const response = await http
      .post('/api/v1/auth/login')
      .set({ 'x-client-type': 'IOS' })
      .send({ email: uniqueEmail(), password: 'focus1234' })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('CR-0046: simultaneous first-generation requests create one shared token', async () => {
    const email = uniqueEmail();
    await seedPending(email);
    await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token: await verificationTokenFromMail(email) })
      .expect(200);
    const signed = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'focus1234' })
      .expect(200);
    const headers = {
      ...web,
      Origin: app.get<ApiEnv>(API_ENV).WEB_APP_URL,
      Authorization: 'Bearer ' + signed.body.accessToken,
    };
    const issue = () =>
      http.post('/api/v1/auth/extension-login-token').set(headers).send({ intent: 'GENERATE' });
    const [first, second] = await Promise.all([issue(), issue()]);
    expect([first.status, second.status].sort()).toEqual([201, 403]);
    const status = await http.get('/api/v1/auth/extension-login-token').set(headers).expect(200);
    expect(status.body).toEqual({ configured: true });
    await issue().expect(403);
    const issued = first.status === 201 ? first : second;
    const result = await http
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'EXTENSION')
      .send({ email, password: issued.body.token })
      .expect(200);
    expect(result.body.user.id).toBe(signed.body.user.id);
  });

  it('AC-AUTH-05: login returns a fresh session; wrong password is a uniform 401', async () => {
    const email = uniqueEmail();
    await seedPending(email);
    const ok = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'focus1234' })
      .expect(200);
    expect(ok.body.user.email).toBe(email);

    const bad = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'wrong-password' })
      .expect(401);
    expect(bad.body.error.code).toBe('AUTH_INVALID_CREDENTIALS');

    const unknown = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email: uniqueEmail(), password: 'whatever123' })
      .expect(401);
    // Identical error for unknown email and wrong password (FR-AUTH-06).
    expect(unknown.body.error.code).toBe('AUTH_INVALID_CREDENTIALS');
  });

  it('AC-AUTH-09: a 6th login from the same IP+email within a minute is rate limited', async () => {
    const email = uniqueEmail();
    await seedPending(email);
    clientIp = '198.51.100.1'; // dedicated budget for this test
    const attempt = () =>
      http.post('/api/v1/auth/login').set(web).send({ email, password: 'focus1234' });

    // 5 logins are allowed (the per-IP limit of 20 is far above; IP+email binds first).
    for (let i = 0; i < 5; i++) await attempt().expect(200);
    const limited = await attempt().expect(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
    // Named throttlers emit Retry-After-<name> (FR-AUTH-12).
    expect(limited.headers['retry-after-login-ip-email']).toBeTruthy();

    // A different email from the same IP is still allowed (IP+email keying).
    const other = uniqueEmail();
    await seedPending(other);
    clientIp = '198.51.100.1';
    await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email: other, password: 'focus1234' })
      .expect(200);
  });

  it('CR-0021: a live refresh session gets the doubled refresh budget, an unknown token does not', async () => {
    const email = uniqueEmail();
    const registerResponse = await seedAndSignIn(email);
    const fkrt = cookieOf(registerResponse);

    // A valid (unrotated, live) session token: the refresh-token throttler
    // reports the doubled budget.
    const live = await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .set('Cookie', fkrt as string)
      .expect(200);
    expect(live.headers['x-ratelimit-limit-refresh-token']).toBe('60');

    // The rotation consumed the original token; the new cookie is live, so it
    // still reports the doubled budget.
    const newCookie = cookieOf(live);
    const rotated = await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .set('Cookie', newCookie as string)
      .expect(200);
    expect(rotated.headers['x-ratelimit-limit-refresh-token']).toBe('60');

    // An unknown (never issued) token maps to no session: anonymous budget.
    const forged = await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .send({ refreshToken: 'forged-token-with-no-session' })
      .expect(401);
    expect(forged.headers['x-ratelimit-limit-refresh-token']).toBe('30');
  });

  it('AC-AUTH-09: the register route allows 5 per hour per IP then rate limits', async () => {
    const ip = '198.51.100.2';
    clientIp = ip;
    const registerAt = () => retiredRegister(uniqueEmail());
    for (let i = 0; i < AUTH_REGISTER_IP_PER_HOUR; i++) await registerAt().expect(404);
    const limited = await registerAt().expect(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });

  it('CR-0046: stale terms cannot revive password registration', async () => {
    clientIp = '198.51.100.4';
    const response = await retiredRegister(uniqueEmail(), '2020-01-01').expect(404);
    expect(response.body.error.code).toBe('FEATURE_DISABLED');
  });

  it('AC-AUTH-06: refresh rotates the token and reusing the old one revokes the family', async () => {
    const email = uniqueEmail();
    const registerResponse = await seedAndSignIn(email);
    const fkrt = cookieOf(registerResponse);
    expect(fkrt).toBeDefined();

    const first = await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .set('Cookie', fkrt as string)
      .expect(200);
    const newCookie = cookieOf(first);
    if (!fkrt) throw new Error('fk_rt cookie missing');

    // Outside the 10 s concurrency grace, reusing the ORIGINAL rotated token
    // must be detected (the grace key expires by then).
    clock.advance(AUTH_REFRESH_REUSE_GRACE_SECONDS * 1000 + 1000);
    const reuse = await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .set('Cookie', fkrt as string)
      .expect(401);
    expect(reuse.body.error.code).toBe('AUTH_REFRESH_REUSED');

    // The whole family is revoked: the new token no longer works either.
    const family = await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .set('Cookie', newCookie as string)
      .expect(401);
    expect(family.body.error.code).toBe('AUTH_REFRESH_INVALID');
  });

  it('AC-AUTH-06: concurrent refresh within the 10 s grace returns the same pair', async () => {
    const email = uniqueEmail();
    const registerResponse = await seedAndSignIn(email);
    const fkrt = cookieOf(registerResponse);
    if (!fkrt) throw new Error('fk_rt cookie missing');

    const [a, b] = await Promise.all([
      http
        .post('/api/v1/auth/refresh')
        .set(web)
        .set('Cookie', fkrt as string),
      http
        .post('/api/v1/auth/refresh')
        .set(web)
        .set('Cookie', fkrt as string),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 200]);
    expect(a.body.accessToken).toBe(b.body.accessToken);
  });

  it('AC-AUTH-06: a rotation race outside the grace window never returns 5xx', async () => {
    const email = uniqueEmail();
    const registerResponse = await seedAndSignIn(email);
    const fkrt = cookieOf(registerResponse);
    if (!fkrt) throw new Error('fk_rt cookie missing');

    // First refresh rotates; the grace key then expires.
    await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .set('Cookie', fkrt as string)
      .expect(200);
    clock.advance(AUTH_REFRESH_REUSE_GRACE_SECONDS * 1000 + 1000);

    // Two twins race with the already-rotated token: the loser must fall
    // through to 401 (reuse/invalid), never a 500 from the rotation unique
    // index (review finding 2: update-first rotation).
    const results = await Promise.all([
      http
        .post('/api/v1/auth/refresh')
        .set(web)
        .set('Cookie', fkrt as string),
      http
        .post('/api/v1/auth/refresh')
        .set(web)
        .set('Cookie', fkrt as string),
      http
        .post('/api/v1/auth/refresh')
        .set(web)
        .set('Cookie', fkrt as string),
    ]);
    const statuses = results.map((res) => res.status);
    expect(statuses.every((status) => status === 401)).toBe(true);
    const codes = results.map((res) => (res.body as { error?: { code?: string } }).error?.code);
    expect(
      codes.every((code) => code === 'AUTH_REFRESH_REUSED' || code === 'AUTH_REFRESH_INVALID'),
    ).toBe(true);
  });

  it('AC-AUTH-04: verify-email activates the account via the mailed link', async () => {
    const email = uniqueEmail();
    await seedPending(email);
    const token = await verificationTokenFromMail(email);
    const response = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token })
      .expect(200);
    expect(response.body.user).toMatchObject({ status: 'ACTIVE', emailVerified: true });

    // Single use: the same token cannot verify again (FR-AUTH-04).
    await http.post('/api/v1/auth/verify-email').set(web).send({ token }).expect(410);
  });

  it('FR-AUTH-05: resend-verification enforces the cooldown and invalidates the old token', async () => {
    const email = uniqueEmail();
    const registerResponse = await seedAndSignIn(email);
    const { accessToken } = registerResponse.body as { accessToken: string };
    const firstToken = await firstVerificationTokenFromMail(email);

    // The register token was just issued: a resend within its 60 s cooldown
    // is rate limited (FR-AUTH-05 part 1). The register token's DB createdAt
    // is the real wall clock, so the fake clock must be within 60 s after it.
    clock.setNow(new Date(Date.now() + 30_000));
    const early = await http
      .post('/api/v1/auth/resend-verification')
      .set(web)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(429);
    expect(early.body.error.code).toBe('RATE_LIMITED');

    // After the cooldown passes, the resend is accepted.
    clock.setNow(new Date(Date.now() + 90_000));
    await http
      .post('/api/v1/auth/resend-verification')
      .set(web)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(202);

    // The first token was invalidated by the resend: only the newest
    // mailed link can verify (FR-AUTH-05 part 2).
    await http.post('/api/v1/auth/verify-email').set(web).send({ token: firstToken }).expect(410);
    const freshToken = await verificationTokenFromMail(email, 2);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token: freshToken })
      .expect(200);
    expect(verified.body.user).toMatchObject({ status: 'ACTIVE', emailVerified: true });
  });

  it('permissions.md §2: a pending-deletion user can sign out but not manage sessions', async () => {
    const email = uniqueEmail();
    await seedPending(email);
    const token = await verificationTokenFromMail(email);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token })
      .expect(200);
    const accessToken = verified.body.accessToken as string;

    // No endpoint starts a deletion yet (M6-05); flip the row like UL-04 will.
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      await connection.db
        .update(users)
        .set({ status: 'PENDING_DELETION' })
        .where(eq(users.email, email));
    } finally {
      await connection.close();
    }

    const denied = await http
      .get('/api/v1/auth/sessions')
      .set(web)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);
    expect(denied.body.error.code).toBe('ACCOUNT_PENDING_DELETION');

    // Signing out must still work, so the user is never trapped in a session.
    await http
      .post('/api/v1/auth/logout-all')
      .set(web)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(204);
  });

  it('AC-AUTH-03: the verification gate rejects unverified accounts (proxy: POST /focus-sessions lands in M2)', async () => {
    const email = uniqueEmail();
    const registerResponse = await seedAndSignIn(email);
    const { accessToken } = registerResponse.body as { accessToken: string };

    const response = await http
      .get('/api/v1/auth/sessions')
      .set(web)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);
    expect(response.body.error.code).toBe('AUTH_EMAIL_NOT_VERIFIED');
  });

  it('permissions.md §2 / FR-AUTH-10: an unverified user can still sign out', async () => {
    const registered = await seedAndSignIn();
    const { accessToken } = registered.body as { accessToken: string };
    await http
      .post('/api/v1/auth/logout')
      .set(web)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(204);
  });

  it('Security: expired or forged bearer tokens are unauthenticated', async () => {
    const response = await http
      .get('/api/v1/auth/sessions')
      .set(web)
      .set('Authorization', 'Bearer not-a-jwt')
      .expect(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('AC-AUTH-07/08: forgot-password returns 202 silently; reset-password works and revokes sessions', async () => {
    const email = uniqueEmail();
    const registerResponse = await seedAndSignIn(email);
    const fkrt = cookieOf(registerResponse);
    if (!fkrt) throw new Error('fk_rt cookie missing');

    // Forgot-password for a known and an unknown address both 202 (FR-AUTH-09).
    await http.post('/api/v1/auth/forgot-password').send({ email }).expect(202);
    await http.post('/api/v1/auth/forgot-password').send({ email: uniqueEmail() }).expect(202);

    const resetToken = await (async () => {
      for (let attempt = 0; attempt < 20; attempt++) {
        const ids = await mailpit.messageIds(email);
        const reset = ids.find(async (id) =>
          (await mailpit.readRaw(id)).includes('/reset-password'),
        );
        if (reset) return extractToken(await mailpit.readRaw(reset), '/en/reset-password');
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      throw new Error('Reset email never arrived');
    })();

    await http
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, password: 'new-focus-123' })
      .expect(204);

    // Old sessions are revoked (FR-AUTH-09).
    await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .set('Cookie', fkrt as string)
      .expect(401);

    // Login with the new password works.
    await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'new-focus-123' })
      .expect(200);
  });

  it('AC-AUTH-10: no response body echoes a password, hash or consumed token', async () => {
    const leakFree = (body: unknown): void => {
      const text = JSON.stringify(body);
      expect(text).not.toMatch(/"(password|passwordHash)"\s*:/i);
      expect(text).not.toMatch(/\$2[aby]\$/);
      expect(text).not.toContain('focus1234');
    };

    const email = uniqueEmail();
    const registered = await seedAndSignIn(email);
    leakFree(registered.body);

    const failed = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'wrong-focus-9' })
      .expect(401);
    leakFree(failed.body);

    // The issuing response is the only place a raw refresh token may appear (FR-AUTH-08).
    const issued = await http
      .post('/api/v1/auth/login')
      .set({ 'x-client-type': 'EXTENSION' })
      .send({ email, password: 'focus1234' })
      .expect(200);
    const issuedToken = issued.body.refreshToken as string;
    expect(issuedToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    leakFree(issued.body);

    const rotated = await http
      .post('/api/v1/auth/refresh')
      .set({ 'x-client-type': 'EXTENSION' })
      .send({ refreshToken: issuedToken })
      .expect(200);
    expect(JSON.stringify(rotated.body)).not.toContain(issuedToken);
    leakFree(rotated.body);

    // A verification response must not echo the single-use action token from the mail.
    const actionToken = await verificationTokenFromMail(email);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token: actionToken })
      .expect(200);
    expect(JSON.stringify(verified.body)).not.toContain(actionToken);
    leakFree(verified.body);

    // Session metadata only: no token material or hashes (FR-AUTH-11).
    const listed = await http
      .get('/api/v1/auth/sessions')
      .set(web)
      .set('Authorization', `Bearer ${verified.body.accessToken as string}`)
      .expect(200);
    const listText = JSON.stringify(listed.body);
    expect(listText).not.toContain(rotated.body.refreshToken as string);
    expect(listText).not.toMatch(/refreshToken|refreshTokenHash/);
  });

  it('FR-AUTH-10/11: list sessions and revoke one; logout-all kills every session', async () => {
    const email = uniqueEmail();
    // Sessions management requires a verified account (permissions §2).
    // Initial pending-account login (1), verification (1), then two logins (2).
    await seedAndSignIn(email);
    const token = await verificationTokenFromMail(email);
    await http.post('/api/v1/auth/verify-email').set(web).send({ token }).expect(200);

    const loginResponse = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'focus1234' })
      .expect(200);
    const accessToken = loginResponse.body.accessToken as string;
    const loginCookie = cookieOf(loginResponse);
    if (!loginCookie) throw new Error('fk_rt cookie missing');

    // A second login creates another session.
    const second = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'focus1234' })
      .expect(200);

    const listResponse = await http
      .get('/api/v1/auth/sessions')
      .set(web)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    const sessions = listResponse.body as Array<{ id: string; current: boolean }>;
    expect(sessions.length).toBe(4);
    expect(sessions.filter((session) => session.current).length).toBe(1);

    // Revoke the session from the second login; it must stop refreshing.
    const other = sessions.find((session) => !session.current)!;
    await http
      .delete(`/api/v1/auth/sessions/${other.id}`)
      .set(web)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(204);

    const secondCookie = cookieOf(second);
    if (!secondCookie) throw new Error('fk_rt cookie missing');
    await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .set('Cookie', secondCookie as string)
      .expect(401);

    // Revoking another user's session is a 404, never a success (permissions §3).
    // The stranger must be ACTIVE to pass the status gate and hit ownership.
    const strangerEmail = uniqueEmail();
    await seedPending(strangerEmail);
    const strangerToken = await verificationTokenFromMail(strangerEmail);
    await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token: strangerToken })
      .expect(200);
    const strangerLogin = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email: strangerEmail, password: 'focus1234' })
      .expect(200);
    await http
      .delete(`/api/v1/auth/sessions/${sessions.find((session) => session.current)!.id}`)
      .set(web)
      .set('Authorization', `Bearer ${strangerLogin.body.accessToken}`)
      .expect(404);

    // Logout-all: every session of the user dies.
    const logoutAllResponse = await http
      .post('/api/v1/auth/logout-all')
      .set(web)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(204);
    expect(logoutAllResponse.body).toEqual({});
    await http
      .post('/api/v1/auth/refresh')
      .set(web)
      .set('Cookie', loginCookie as string)
      .expect(401);
  });

  it('FR-AUTH-07/10: a verified user reaches a protected route and logout ends the session', async () => {
    const email = uniqueEmail();
    await seedPending(email);
    const token = await verificationTokenFromMail(email);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token })
      .expect(200);
    const { accessToken } = verified.body as { accessToken: string };

    // Unverified sessions are gated, so re-login after verification to be ACTIVE.
    const relogin = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'focus1234' })
      .expect(200);
    const freshToken = relogin.body.accessToken as string;

    await http
      .get('/api/v1/auth/sessions')
      .set(web)
      .set('Authorization', `Bearer ${freshToken}`)
      .expect(200);

    await http
      .post('/api/v1/auth/logout')
      .set(web)
      .set('Authorization', `Bearer ${freshToken}`)
      .expect(204);
    void accessToken;
  });
});
