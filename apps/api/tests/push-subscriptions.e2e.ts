import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { configureHttp } from '../src/http';
import { MailpitClient } from './fixtures/mailpit';

/** M6-04: Web Push subscription management. */
describe('M6-04 push subscriptions', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clientIp = '172.16.100.1';
  let ipCounter = 0;
  const web = { 'x-client-type': 'WEB' };

  const uniqueEmail = () => `m6-04-${randomUUID()}@example.test`;
  const register = (email = uniqueEmail()) => {
    clientIp = `172.16.100.${(ipCounter = (ipCounter % 200) + 1)}`;
    return http.post('/api/v1/auth/register').set(web).send({
      email,
      displayName: 'M6-04 User',
      password: 'focus1234',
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

  const activeUser = async (): Promise<string> => {
    const email = uniqueEmail();
    await register(email).expect(201);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token: await tokenFromMail(email) })
      .expect(200);
    return verified.body.accessToken as string;
  };

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const subscription = () => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/${randomUUID()}`,
    keys: { p256dh: 'p'.repeat(30), auth: 'a'.repeat(20) },
  });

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

  it('returns the VAPID public key without authentication', async () => {
    const response = await http.get('/api/v1/push-subscriptions/vapid-public-key').expect((res) => {
      expect([200, 404]).toContain(res.status);
    });
    if (process.env.VAPID_PUBLIC_KEY) {
      expect(response.body.key).toBe(process.env.VAPID_PUBLIC_KEY);
    } else {
      expect(response.body.error.code).toBe('FEATURE_DISABLED');
    }
  });

  it('upserts a subscription by endpoint and scopes deletion by owner', async () => {
    const token = await activeUser();
    const other = await activeUser();
    const input = subscription();
    const created = await http
      .post('/api/v1/push-subscriptions')
      .set(web)
      .set(auth(token))
      .send(input)
      .expect(201);
    const repeat = await http
      .post('/api/v1/push-subscriptions')
      .set(web)
      .set(auth(token))
      .send({ ...input, keys: { p256dh: 'q'.repeat(30), auth: 'b'.repeat(20) } })
      .expect(201);
    expect(repeat.body.id).toBe(created.body.id);

    await http
      .delete(`/api/v1/push-subscriptions/${created.body.id}`)
      .set(web)
      .set(auth(other))
      .expect(404);
    await http
      .delete(`/api/v1/push-subscriptions/${created.body.id}`)
      .set(web)
      .set(auth(token))
      .expect(204);
    await http
      .delete(`/api/v1/push-subscriptions/${created.body.id}`)
      .set(web)
      .set(auth(token))
      .expect(404);
  });

  it("does not transfer another user's endpoint ownership", async () => {
    const owner = await activeUser();
    const other = await activeUser();
    const input = subscription();
    const first = await http
      .post('/api/v1/push-subscriptions')
      .set(web)
      .set(auth(owner))
      .send(input)
      .expect(201);
    const second = await http
      .post('/api/v1/push-subscriptions')
      .set(web)
      .set(auth(other))
      .send(input)
      .expect(201);
    expect(second.body.id).not.toBe(first.body.id);
    await http
      .delete(`/api/v1/push-subscriptions/${first.body.id}`)
      .set(web)
      .set(auth(owner))
      .expect(404);
  });

  it('rejects anonymous and malformed subscriptions', async () => {
    await http.post('/api/v1/push-subscriptions').set(web).send(subscription()).expect(401);
    const token = await activeUser();
    await http
      .post('/api/v1/push-subscriptions')
      .set(web)
      .set(auth(token))
      .send({ endpoint: 'not-a-url', keys: { p256dh: 'short', auth: 'short' } })
      .expect(400);
  });
});
