import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { createDb, dailyStats, enforcementSettings, goalAchievements } from '@fokuslah/db';
import { eq } from 'drizzle-orm';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import { MailpitClient } from './fixtures/mailpit';
import { seedPendingPasswordAccount } from './fixtures/legacy-password-account';

/** M1-03: profile, preferences, goals, onboarding and goals→notification flow. */
describe('M1-03 users', () => {
  let app: NestExpressApplication;
  let clock: FakeClock;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clientIp = '203.0.113.1';
  const web = { 'x-client-type': 'WEB' };

  const uniqueEmail = () => `m1-03-${randomUUID()}@example.test`;

  const seedPending = (email = uniqueEmail()) => {
    clientIp = `203.0.113.${(registerIpCounter = (registerIpCounter % 200) + 1)}`;
    return seedPendingPasswordAccount(app, {
      email,
      displayName: 'M1-03 User',
      password: 'focus1234',
    });
  };
  let registerIpCounter = 0;

  const tokenFromMail = async (email: string): Promise<string> => {
    await expect
      .poll(async () => (await mailpit.messageIds(email)).length, { timeout: 5000 })
      .toBeGreaterThan(0);
    const ids = await mailpit.messageIds(email);
    const raw = await mailpit.readRaw(ids[0]!);
    const decoded = raw.replaceAll(/=\r?\n/g, '').replaceAll('=3D', '=');
    const match = decoded.match(/verify-email\?token=([A-Za-z0-9_-]+)/);
    if (!match?.[1]) throw new Error(`No verification token for ${email}`);
    return match[1];
  };

  const activeUser = async (): Promise<{ id: string; email: string; accessToken: string }> => {
    const email = uniqueEmail();
    await seedPending(email);
    const token = await tokenFromMail(email);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token })
      .expect(200);
    return {
      id: verified.body.user.id as string,
      email,
      accessToken: verified.body.accessToken as string,
    };
  };

  const auth = (accessToken: string) => ({ Authorization: `Bearer ${accessToken}` });

  beforeAll(async () => {
    clock = new FakeClock(new Date('2026-12-01T08:00:00.000Z'));
    const module = await NestTest.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = module.createNestApplication<NestExpressApplication>({ logger: false });
    configureHttp(app);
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

  it('AC-USR-12: owner can edit and clear private pronouns without changing account creation', async () => {
    const owner = await activeUser();
    const other = await activeUser();
    const original = await http
      .get('/api/v1/users/me')
      .set(web)
      .set(auth(owner.accessToken))
      .expect(200);
    expect(original.body).toMatchObject({ pronouns: null, displayName: 'M1-03 User' });
    expect(original.body.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const update = (pronouns: string | null) =>
      http.patch('/api/v1/users/me').set(web).set(auth(owner.accessToken)).send({ pronouns });
    await update('😀'.repeat(51)).expect(400);
    await update('they\n/them').expect(400);
    const saved = await update('  they/them  ').expect(200);
    expect(saved.body).toMatchObject({
      id: owner.id,
      pronouns: 'they/them',
      createdAt: original.body.createdAt,
    });
    const otherMe = await http
      .get('/api/v1/users/me')
      .set(web)
      .set(auth(other.accessToken))
      .expect(200);
    expect(otherMe.body).toMatchObject({ id: other.id, pronouns: null });
    const cleared = await update(null).expect(200);
    expect(cleared.body).toMatchObject({ pronouns: null, createdAt: original.body.createdAt });
  });
  it('AC-USR-01: patching the theme changes only the theme', async () => {
    const user = await activeUser();
    const before = await http
      .get('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);

    const patched = await http
      .patch('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(user.accessToken))
      .send({ theme: 'DARK' })
      .expect(200);

    expect(patched.body.theme).toBe('DARK');
    expect(patched.body.timezone).toBe(before.body.timezone);
    expect(patched.body.locale).toBe(before.body.locale);
    expect(patched.body.notificationSettings).toEqual(before.body.notificationSettings);
  });

  it('AC-USR-02: an invalid IANA timezone is a validation error', async () => {
    const user = await activeUser();
    const response = await http
      .patch('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(user.accessToken))
      .send({ timezone: 'Mars/Base' })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('AC-USR-05: onboarding resumes at the first incomplete step', async () => {
    const user = await activeUser();
    const me = () => http.get('/api/v1/users/me').set(web).set(auth(user.accessToken)).expect(200);

    await expect(me()).resolves.toMatchObject({
      body: {
        userCategory: null,
        focusAims: [],
        onboarding: { completed: false, nextStep: 'CATEGORY' },
      },
    });

    await http
      .patch('/api/v1/users/me/onboarding')
      .set(web)
      .set(auth(user.accessToken))
      .send({
        step: 'CATEGORY',
        data: { category: 'STUDENT', aims: ['EXAM_PREP', 'DEEP_WORK'] },
      })
      .expect(200);
    await expect(me()).resolves.toMatchObject({
      body: {
        userCategory: 'STUDENT',
        focusAims: ['EXAM_PREP', 'DEEP_WORK'],
        onboarding: { nextStep: 'GOALS' },
      },
    });

    await http
      .patch('/api/v1/users/me/onboarding')
      .set(web)
      .set(auth(user.accessToken))
      .send({ step: 'GOALS', data: { goals: { daily: 120, weekly: 600, monthly: 2400 } } })
      .expect(200);
    await expect(me()).resolves.toMatchObject({
      body: { onboarding: { completed: false, nextStep: 'WEEK' } },
    });

    await http
      .patch('/api/v1/users/me/onboarding')
      .set(web)
      .set(auth(user.accessToken))
      .send({ step: 'WEEK', data: {} })
      .expect(200);
    await expect(me()).resolves.toMatchObject({
      body: { onboarding: { nextStep: 'PERMISSIONS' } },
    });

    await http
      .patch('/api/v1/users/me/onboarding')
      .set(web)
      .set(auth(user.accessToken))
      .send({ step: 'PERMISSIONS', data: {} })
      .expect(200);
    await expect(me()).resolves.toMatchObject({
      body: { onboarding: { nextStep: 'BLOCKING' } },
    });

    // Re-login: the stored step survives because it is persisted, not derived.
    const login = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email: user.email, password: 'focus1234' })
      .expect(200);
    expect(login.body.user.onboarding).toEqual({
      completed: false,
      nextStep: 'BLOCKING',
    });
    const resumed = await http
      .get('/api/v1/users/me')
      .set(web)
      .set(auth(login.body.accessToken as string))
      .expect(200);
    expect(resumed.body.onboarding).toEqual({ completed: false, nextStep: 'BLOCKING' });
    const blocking = await http
      .patch('/api/v1/users/me/onboarding')
      .set(web)
      .set(auth(login.body.accessToken as string))
      .send({ step: 'BLOCKING', data: {} })
      .expect(200);
    expect(blocking.body.onboarding).toEqual({ completed: false, nextStep: 'PAIRING' });

    await http
      .patch('/api/v1/users/me/onboarding')
      .set(web)
      .set(auth(user.accessToken))
      .send({ step: 'PAIRING', data: {} })
      .expect(200);
    await http
      .patch('/api/v1/users/me/onboarding')
      .set(web)
      .set(auth(user.accessToken))
      .send({ step: 'FIRST_SESSION' })
      .expect(200);
    await expect(me()).resolves.toMatchObject({
      body: { onboarding: { completed: true, nextStep: null } },
    });
  });

  it('FR-USR-13: reset onboarding restarts at the category step', async () => {
    const user = await activeUser();
    const me = () => http.get('/api/v1/users/me').set(web).set(auth(user.accessToken)).expect(200);
    const schedule = [
      { weekday: 'MONDAY', startTime: '09:00', endTime: '12:00', isPreferred: true },
      { weekday: 'TUESDAY', startTime: '17:00', endTime: '21:00', isPreferred: false },
    ];
    await http
      .put('/api/v1/availability-windows')
      .set(web)
      .set(auth(user.accessToken))
      .send({ windows: schedule })
      .expect(200);
    const readSchedule = () =>
      http.get('/api/v1/availability-windows').set(web).set(auth(user.accessToken)).expect(200);
    const before = (await readSchedule()).body;
    expect(before).toEqual(
      expect.arrayContaining(schedule.map((row) => expect.objectContaining(row))),
    );

    await http
      .patch('/api/v1/users/me/onboarding')
      .set(web)
      .set(auth(user.accessToken))
      .send({
        step: 'CATEGORY',
        data: { category: 'STUDENT', aims: ['EXAM_PREP'] },
      })
      .expect(200);
    await http
      .patch('/api/v1/users/me/onboarding')
      .set(web)
      .set(auth(user.accessToken))
      .send({ step: 'FIRST_SESSION' })
      .expect(200);
    await expect(me()).resolves.toMatchObject({
      body: { onboarding: { completed: true, nextStep: null } },
    });

    await expect(
      http.delete('/api/v1/users/me/onboarding').set(web).set(auth(user.accessToken)).expect(200),
    ).resolves.toMatchObject({
      body: {
        userCategory: null,
        focusAims: [],
        onboarding: { completed: false, nextStep: 'CATEGORY' },
      },
    });
    expect((await readSchedule()).body).toEqual(before);
  });

  it('AC-USR-03: a target below today progress creates one achievement and one notification', async () => {
    const user = await activeUser();
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      // BR-GOAL-01 progress lives in daily_stats; 90 productive minutes today.
      await connection.db.insert(dailyStats).values({
        userId: user.id,
        localDate: '2026-12-01',
        focusSeconds: 5400,
        productiveSeconds: 5400,
        violationSeconds: 0,
      });
    } finally {
      await connection.close();
    }

    const setGoals = () =>
      http
        .put('/api/v1/users/me/goals')
        .set(web)
        .set(auth(user.accessToken))
        .send({ daily: 60, weekly: null, monthly: null })
        .expect(200);

    await setGoals();
    // Repeating the same target must not create a second achievement or notification.
    await setGoals();

    const notifications = await http
      .get('/api/v1/notifications')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    const achieved = (notifications.body.items as { type: string }[]).filter(
      (item) => item.type === 'GOAL_ACHIEVED',
    );
    expect(achieved).toHaveLength(1);

    const check = createDb(process.env.DATABASE_URL as string);
    try {
      const achievements = await check.db
        .select()
        .from(goalAchievements)
        .where(eq(goalAchievements.userId, user.id));
      expect(achievements).toEqual([
        expect.objectContaining({ period: 'DAILY', periodStart: '2026-12-01', targetMinutes: 60 }),
      ]);
    } finally {
      await check.close();
    }
  });

  it('AC-USR-04: deleting the daily goal disables daily accountability', async () => {
    const user = await activeUser();
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      await connection.db
        .insert(enforcementSettings)
        .values({ userId: user.id, dailyAccountabilityEnabled: true });
    } finally {
      await connection.close();
    }

    await http
      .put('/api/v1/users/me/goals')
      .set(web)
      .set(auth(user.accessToken))
      .send({ daily: null, weekly: 600, monthly: null })
      .expect(200);

    const check = createDb(process.env.DATABASE_URL as string);
    try {
      const [settings] = await check.db
        .select()
        .from(enforcementSettings)
        .where(eq(enforcementSettings.userId, user.id));
      expect(settings?.dailyAccountabilityEnabled).toBe(false);
    } finally {
      await check.close();
    }
  });

  it('rejects unknown preference keys instead of stripping them (FR-USR-03)', async () => {
    const user = await activeUser();
    const response = await http
      .patch('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(user.accessToken))
      .send({ theme: 'DARK', unknownKey: 1 })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');

    // P4-only fields stay closed until the social phase.
    await http
      .patch('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(user.accessToken))
      .send({ leaderboardOptIn: true })
      .expect(400);
  });

  it('rejects an unauthenticated request and an out-of-range goal', async () => {
    await http.get('/api/v1/users/me').set(web).expect(401);
    const user = await activeUser();
    await http
      .put('/api/v1/users/me/goals')
      .set(web)
      .set(auth(user.accessToken))
      .send({ daily: 10, weekly: null, monthly: null })
      .expect(400);
  });

  it('records and revokes consents with the disclosure version (FR-USR-08)', async () => {
    const user = await activeUser();

    await http
      .post('/api/v1/users/me/consents')
      .set(web)
      .set(auth(user.accessToken))
      .send({ type: 'CAMERA_MONITORING' })
      .expect(204);
    const granted = await http
      .get('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(granted.body.monitoringConsentAt).toEqual(expect.any(String));

    await http
      .delete('/api/v1/users/me/consents/CAMERA_MONITORING')
      .set(web)
      .set(auth(user.accessToken))
      .expect(204);
    const revoked = await http
      .get('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(revoked.body.monitoringConsentAt).toBeNull();
  });

  it('changes the password, revokes other sessions and notifies (FR-USR-09)', async () => {
    const user = await activeUser();
    // A second client gets its own refresh token before the change.
    const other = await http
      .post('/api/v1/auth/login')
      .set({ 'x-client-type': 'EXTENSION' })
      .send({ email: user.email, password: 'focus1234' })
      .expect(200);
    const otherRefresh = other.body.refreshToken as string;

    const wrong = await http
      .post('/api/v1/users/me/password')
      .set(web)
      .set(auth(user.accessToken))
      .send({ currentPassword: 'wrong-pass-1', newPassword: 'newfocus123' })
      .expect(401);
    expect(wrong.body.error.code).toBe('AUTH_INVALID_CREDENTIALS');

    await http
      .post('/api/v1/users/me/password')
      .set(web)
      .set(auth(user.accessToken))
      .send({ currentPassword: 'focus1234', newPassword: 'newfocus123' })
      .expect(204);

    // The other client's refresh token is revoked; the current session survives.
    await http
      .post('/api/v1/auth/refresh')
      .set({ 'x-client-type': 'EXTENSION' })
      .send({ refreshToken: otherRefresh })
      .expect(401);
    await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email: user.email, password: 'newfocus123' })
      .expect(200);

    // PASSWORD_CHANGED is a critical email; no in-app record (EMAIL-only channel).
    await expect
      .poll(async () => (await mailpit.messageIds(user.email)).length, { timeout: 5000 })
      .toBeGreaterThan(1);
  });

  it('lets an unverified account read its profile and change presentation only', async () => {
    const email = uniqueEmail();
    await seedPending(email);
    const signedIn = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'focus1234' })
      .expect(200);
    const token = signedIn.body.accessToken as string;

    await http.get('/api/v1/users/me').set(web).set(auth(token)).expect(200);

    await http
      .patch('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(token))
      .send({ theme: 'LIGHT' })
      .expect(200);

    const denied = await http
      .patch('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(token))
      .send({ weekStartsOn: 'SUNDAY' })
      .expect(403);
    expect(denied.body.error.code).toBe('AUTH_EMAIL_NOT_VERIFIED');

    // Goals and onboarding still require ACTIVE.
    await http.get('/api/v1/users/me/goals').set(web).set(auth(token)).expect(403);
  });
});
