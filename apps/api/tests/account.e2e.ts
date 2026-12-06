import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { createDb, notifications } from '@fokuslah/db';
import { eq } from 'drizzle-orm';
import { AppModule } from '../src/app.module';
import { configureHttp } from '../src/http';
import { RetentionService } from '../src/modules/account/retention.service';
import { MailpitClient } from './fixtures/mailpit';

// Deterministic local encryption key for this suite (production requires its own).
process.env.FILE_ENCRYPTION_KEYS ??= `1:${Buffer.alloc(32, 7).toString('base64')}`;

/** M6-05: account deletion and data export (AC-USR-06…08). */
describe('M6-05 account data', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clientIp = '172.16.101.1';
  let ipCounter = 0;
  const web = { 'x-client-type': 'WEB' };
  const password = 'focus1234';

  const uniqueEmail = () => `m6-05-${randomUUID()}@example.test`;
  const register = (email = uniqueEmail()) => {
    clientIp = `172.16.101.${(ipCounter = (ipCounter % 200) + 1)}`;
    return http.post('/api/v1/auth/register').set(web).send({
      email,
      displayName: 'M6-05 User',
      password,
      acceptTerms: true,
      termsVersion: '2026-11-01',
      timezone: 'Asia/Kuala_Lumpur',
    });
  };

  const tokenFromMail = async (email: string): Promise<string> => {
    await expect
      .poll(async () => (await mailpit.messageIds(email)).length, { timeout: 5000 })
      .toBeGreaterThan(0);
    const ids = await mailpit.messageIds(email);
    const raw = await mailpit.readRaw(ids[0]!);
    const decoded = raw.replaceAll(/=\r?\n/g, '').replaceAll('=3D', '=');
    const match = decoded.match(/verify-email\?token=([A-Za-z0-9_-]+)/);
    if (!match?.[1]) throw new Error('No verification token');
    return match[1];
  };

  const activeUser = async (): Promise<{ id: string; email: string; token: string }> => {
    const email = uniqueEmail();
    await register(email).expect(201);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token: await tokenFromMail(email) })
      .expect(200);
    return {
      id: verified.body.user.id as string,
      email,
      token: verified.body.accessToken as string,
    };
  };

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const module = await NestTest.createTestingModule({ imports: [AppModule] }).compile();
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

  it('AC-USR-06/07: deletion requires the password, blocks endpoints and can be cancelled', async () => {
    const user = await activeUser();
    await http
      .post('/api/v1/users/me/deletion')
      .set(web)
      .set(auth(user.token))
      .send({ password: 'wrong-password' })
      .expect(401);
    const pending = await http
      .post('/api/v1/users/me/deletion')
      .set(web)
      .set(auth(user.token))
      .send({ password })
      .expect(202);
    expect(pending.body.status).toBe('PENDING_DELETION');
    await http.get('/api/v1/notifications').set(web).set(auth(user.token)).expect(403);

    const cancelled = await http
      .delete('/api/v1/users/me/deletion')
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(cancelled.body.status).toBe('ACTIVE');
    await http.get('/api/v1/notifications').set(web).set(auth(user.token)).expect(200);
  });

  it('AC-USR-06: deletion revokes the other auth session', async () => {
    const user = await activeUser();
    const second = request.agent(app.getHttpServer());
    await second
      .post('/api/v1/auth/login')
      .set(web)
      .send({ email: user.email, password })
      .expect(200);
    await http
      .post('/api/v1/users/me/deletion')
      .set(web)
      .set(auth(user.token))
      .send({ password })
      .expect(202);
    await second.post('/api/v1/auth/refresh').set(web).expect(401);
    await http.get('/api/v1/users/me').set(web).set(auth(user.token)).expect(200);
  });

  it('AC-USR-08: export contains owned data without hashes and is limited to one per day', async () => {
    const user = await activeUser();
    await http
      .patch('/api/v1/users/me')
      .set(web)
      .set(auth(user.token))
      .send({ pronouns: 'they/them', profileStatus: { kind: 'CUSTOM', text: 'Writing' } })
      .expect(200);
    const pixels = Buffer.alloc(256 * 256 * 4, 127);
    const avatar = '/api/v1/users/me/avatar';
    const options = { filename: 'avatar.rgba', contentType: 'application/octet-stream' };
    await http
      .put(avatar)
      .set(web)
      .set(auth(user.token))
      .attach('pixels', pixels.subarray(0, 10), options)
      .expect(400);
    await http
      .put(avatar)
      .set(web)
      .set(auth(user.token))
      .attach('pixels', pixels, options)
      .expect(204);
    await http
      .get(avatar)
      .set(web)
      .set(auth(user.token))
      .expect('Cache-Control', 'no-store')
      .expect('Content-Type', /image\/png/)
      .expect(200);
    await http
      .post('/api/v1/tasks')
      .set(web)
      .set(auth(user.token))
      .send({ title: 'Export me' })
      .expect(201);
    const created = await http
      .post('/api/v1/users/me/exports')
      .set(web)
      .set(auth(user.token))
      .expect(202);
    expect(created.body.status).toBe('READY');
    const list = await http
      .get('/api/v1/users/me/exports')
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(list.body).toHaveLength(1);
    const download = await http
      .get(`/api/v1/users/me/exports/${created.body.id}/download`)
      .set(web)
      .set(auth(user.token))
      .expect(200)
      .expect(
        'Content-Disposition',
        /attachment; filename="fokuslah-export-\d{4}-\d{2}-\d{2}\.json"/,
      )
      .expect('Cache-Control', 'no-store');
    expect(download.body).not.toHaveProperty('type', 'Buffer');
    const body = download.body as Record<string, unknown>;
    expect(body).toHaveProperty('user.pronouns', 'they/them');
    expect(body).toHaveProperty('user.profileStatus', { kind: 'CUSTOM', text: 'Writing' });
    expect(body).toHaveProperty('profileAvatar.contentType', 'image/png');
    expect(body).toHaveProperty('preferences');
    expect(body).toHaveProperty('tasks');
    expect(body).toHaveProperty('habits');
    expect(body).toHaveProperty('notifications');
    expect(body).toHaveProperty('focusSessions');
    expect((body.tasks as { title: string }[])[0]?.title).toBe('Export me');
    const raw = JSON.stringify(body);
    for (const secret of [
      'passwordHash',
      'refreshTokenHash',
      'tokenHash',
      'codeHash',
      'p256dh',
      'endpoint',
    ])
      expect(raw).not.toContain(secret);

    const other = await activeUser();
    await http.get(avatar).set(web).set(auth(other.token)).expect(404);
    await http.delete(avatar).set(web).set(auth(user.token)).expect(204);
    await http.get(avatar).set(web).set(auth(user.token)).expect(404);
    await http
      .get(`/api/v1/users/me/exports/${created.body.id}/download`)
      .set(web)
      .set(auth(other.token))
      .expect(404);
    await http.post('/api/v1/users/me/exports').set(web).set(auth(user.token)).expect(429);
  });

  it('BR-DATA-02: the retention job deletes only rows past the window', async () => {
    const user = await activeUser();
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      const oldId = randomUUID();
      const recentId = randomUUID();
      await connection.db.insert(notifications).values([
        {
          id: oldId,
          userId: user.id,
          type: 'GOAL_ACHIEVED',
          titleKey: 'notifications.goalAchieved.title',
          bodyKey: 'notifications.goalAchieved.body',
          params: {},
          deliveredChannels: ['IN_APP'],
          dedupeKey: null,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
        },
        {
          id: recentId,
          userId: user.id,
          type: 'GOAL_ACHIEVED',
          titleKey: 'notifications.goalAchieved.title',
          bodyKey: 'notifications.goalAchieved.body',
          params: {},
          deliveredChannels: ['IN_APP'],
          dedupeKey: null,
          createdAt: new Date('2026-11-01T00:00:00.000Z'),
        },
      ]);
      await app.get(RetentionService).run(new Date('2026-12-02T00:00:00.000Z'));
      const rows = await connection.db
        .select({ id: notifications.id })
        .from(notifications)
        .where(eq(notifications.userId, user.id));
      expect(rows.map((row) => row.id)).toEqual([recentId]);
    } finally {
      await connection.close();
    }
  });
});
