import type { Locale } from '@fokuslah/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { createDb, userPreferences } from '@fokuslah/db';
import { eq } from 'drizzle-orm';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { NOTIFICATION_FOCUS_STATE } from '../src/modules/notifications/focus-state';
import { PUSH_SENDER } from '../src/modules/notifications/push-sender';
import { MailpitClient } from './fixtures/mailpit';
import { seedPendingPasswordAccount } from './fixtures/legacy-password-account';

/**
 * M1-02 notifications e2e: real Postgres, Redis 15 and Mailpit. Internal
 * callers reach `notify()` through the Nest container (no HTTP trigger exists
 * until goals and sessions land); the in-app surface is exercised over HTTP.
 */
describe('M1-02 notifications', () => {
  let app: NestExpressApplication;
  let clock: FakeClock;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clientIp = '203.0.113.1';
  const web = { 'x-client-type': 'WEB' };
  const pushSend = vi.fn().mockResolvedValue(true);
  let inFocus = false;
  const focusState = { isInFocusInterval: vi.fn(async () => inFocus) };

  const uniqueEmail = () => `m1-02-${randomUUID()}@example.test`;

  const seedPending = (email = uniqueEmail(), locale?: Locale) => {
    clientIp = `203.0.113.${(registerIpCounter = (registerIpCounter % 200) + 1)}`;
    return seedPendingPasswordAccount(app, {
      email,
      displayName: 'M1-02 User',
      password: 'focus1234',
      locale,
    });
  };
  let registerIpCounter = 0;

  const tokenFromMail = async (email: string): Promise<string> => {
    // Poll with expect.poll instead of sleeping (testing.md §4).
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
      .overrideProvider(PUSH_SENDER)
      .useValue({ send: pushSend })
      .overrideProvider(NOTIFICATION_FOCUS_STATE)
      .useValue(focusState)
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

  it('lists an empty in-app center for a new account', async () => {
    const user = await activeUser();
    const response = await http
      .get('/api/v1/notifications')
      .set(web)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    expect(response.body).toMatchObject({
      items: [],
      page: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    const unread = await http
      .get('/api/v1/notifications/unread-count')
      .set(web)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(200);
    expect(unread.body).toEqual({ count: 0 });
  });

  beforeEach(() => {
    inFocus = false;
    pushSend.mockClear();
  });

  it('AC-NTF-02: a goal during a focus interval defers push but keeps the in-app row', async () => {
    const user = await activeUser();
    const notifications = app.get(NotificationsService);
    inFocus = true;
    await notifications.notify({
      userId: user.id,
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
    });
    expect(pushSend).not.toHaveBeenCalled();
    const listed = await http
      .get('/api/v1/notifications')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(listed.body.items).toHaveLength(1);

    inFocus = false;
    await notifications.flushDeferred(user.id);
    expect(pushSend).toHaveBeenCalledTimes(2); // WEB_PUSH and ANDROID_PUSH
  });

  it('AC-NTF-04: disabling WEB_PUSH keeps the in-app notification', async () => {
    const user = await activeUser();
    await http
      .patch('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(user.accessToken))
      .send({
        notificationSettings: {
          types: { GOAL_ACHIEVED: { IN_APP: true, WEB_PUSH: false, ANDROID_PUSH: false } },
        },
      })
      .expect(200);
    const notifications = app.get(NotificationsService);
    await notifications.notify({
      userId: user.id,
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-02' },
    });
    expect(pushSend).not.toHaveBeenCalled();
    const listed = await http
      .get('/api/v1/notifications')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(listed.body.items).toHaveLength(1);
  });

  it('AC-NTF-01: achieving the same goal twice creates one notification', async () => {
    const user = await activeUser();
    const notifications = app.get(NotificationsService);
    const params = { period: 'DAILY', periodStart: '2026-12-01' };

    const first = await notifications.notify({ userId: user.id, type: 'GOAL_ACHIEVED', params });
    const second = await notifications.notify({ userId: user.id, type: 'GOAL_ACHIEVED', params });
    expect(first.created).toBe(true);
    expect(second.created).toBe(false); // NR-02: dedupeKey GOAL_ACHIEVED:DAILY:2026-12-01

    const listed = await http
      .get('/api/v1/notifications')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(listed.body.items).toHaveLength(1);
    expect(listed.body.items[0]).toMatchObject({
      type: 'GOAL_ACHIEVED',
      titleKey: 'notifications.goalAchieved.title',
      deliveredChannels: ['IN_APP', 'WEB_PUSH', 'ANDROID_PUSH'],
    });
    expect(listed.body.items[0].createdAt).toBe('2026-12-01T08:00:00.000Z');
  });

  it('marks one notification read and rejects an unknown id (FR-NTF-06)', async () => {
    const user = await activeUser();
    const notifications = app.get(NotificationsService);
    await notifications.notify({
      userId: user.id,
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
    });
    const listed = await http
      .get('/api/v1/notifications')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    const id = listed.body.items[0].id as string;

    await http
      .post(`/api/v1/notifications/${id}/read`)
      .set(web)
      .set(auth(user.accessToken))
      .expect(204);
    const unread = await http
      .get('/api/v1/notifications/unread-count')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(unread.body).toEqual({ count: 0 });

    // Already read is idempotent, an unknown id is a 404.
    await http
      .post(`/api/v1/notifications/${id}/read`)
      .set(web)
      .set(auth(user.accessToken))
      .expect(204);
    await http
      .post(`/api/v1/notifications/${randomUUID()}/read`)
      .set(web)
      .set(auth(user.accessToken))
      .expect(404);

    // Another user's id is indistinguishable from a missing one (permissions §3).
    const stranger = await activeUser();
    await http
      .post(`/api/v1/notifications/${id}/read`)
      .set(web)
      .set(auth(stranger.accessToken))
      .expect(404);

    await notifications.notify({
      userId: user.id,
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-02' },
    });
    await http
      .post('/api/v1/notifications/read-all')
      .set(web)
      .set(auth(user.accessToken))
      .expect(204);
    const after = await http
      .get('/api/v1/notifications?unreadOnly=true')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(after.body.items).toEqual([]);
    const unreadAfter = await http
      .get('/api/v1/notifications/unread-count')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(unreadAfter.body).toEqual({ count: 0 }); // mark-all invalidates the cache
  });

  it('rejects anonymous requests and invalid query parameters', async () => {
    await http.get('/api/v1/notifications').set(web).expect(401);
    const user = await activeUser();
    for (const query of ['unreadOnly=yes', 'limit=0', 'page=0']) {
      const response = await http
        .get(`/api/v1/notifications?${query}`)
        .set(web)
        .set(auth(user.accessToken))
        .expect(400);
      expect(response.body.error.code).toBe('VALIDATION_FAILED');
    }
  });

  it('NR-02: dedupes a push-only delivery when IN_APP is disabled', async () => {
    const user = await activeUser();
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      const [preference] = await connection.db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, user.id))
        .limit(1);
      const settings = preference?.notificationSettings;
      if (!settings) throw new Error('Preferences missing');
      await connection.db
        .update(userPreferences)
        .set({
          notificationSettings: {
            ...settings,
            types: {
              ...settings.types,
              GOAL_ACHIEVED: { IN_APP: false, WEB_PUSH: true, ANDROID_PUSH: true },
            },
          },
        })
        .where(eq(userPreferences.userId, user.id));
    } finally {
      await connection.close();
    }

    pushSend.mockClear();
    const notifications = app.get(NotificationsService);
    const params = { period: 'DAILY', periodStart: '2026-12-01' };
    await notifications.notify({ userId: user.id, type: 'GOAL_ACHIEVED', params });
    await notifications.notify({ userId: user.id, type: 'GOAL_ACHIEVED', params });

    expect(pushSend).toHaveBeenCalledTimes(2); // one delivery, both push channels
    const listed = await http
      .get('/api/v1/notifications')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(listed.body.items).toEqual([]);
  });

  it('AC-NTF-03: the fourth normal push in four hours stays in-app only', async () => {
    const user = await activeUser();
    const notifications = app.get(NotificationsService);
    pushSend.mockClear();

    for (const day of ['01', '02', '03', '04']) {
      await notifications.notify({
        userId: user.id,
        type: 'GOAL_ACHIEVED',
        params: { period: 'DAILY', periodStart: `2026-12-${day}` },
      });
    }

    // Two push channels per delivery, three deliveries; the fourth is throttled (NR-04).
    expect(pushSend).toHaveBeenCalledTimes(6);
    const listed = await http
      .get('/api/v1/notifications')
      .set(web)
      .set(auth(user.accessToken))
      .expect(200);
    expect(listed.body.items).toHaveLength(4);
  });

  it('AC-NTF-06: the verification email renders in the user locale', async () => {
    const email = uniqueEmail();
    await seedPending(email, 'ms');
    await tokenFromMail(email);

    const ids = await mailpit.messageIds(email);
    const raw = await mailpit.readRaw(ids[0]!);
    const subject = raw.match(/^Subject: (.+)$/m)?.[1] ?? '';
    expect(subject).toContain('Sahkan emel anda');
    // Quoted-printable soft breaks split the verification URL across lines.
    const decoded = raw.replaceAll(/=\r?\n/g, '').replaceAll('=3D', '=');
    expect(decoded).toContain('/ms/verify-email?token=');
  });

  it('gates the notification center on a verified account (permissions §2)', async () => {
    const email = uniqueEmail();
    await seedPending(email);
    const signedIn = await http
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email, password: 'focus1234' })
      .expect(200);
    const response = await http
      .get('/api/v1/notifications')
      .set(web)
      .set(auth(signedIn.body.accessToken as string))
      .expect(403);
    expect(response.body.error.code).toBe('AUTH_EMAIL_NOT_VERIFIED');
  });
});
