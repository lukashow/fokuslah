import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { createDb, hydrationLogs } from '@fokuslah/db';
import { eq } from 'drizzle-orm';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import { MailpitClient } from './fixtures/mailpit';

/** M6-02 hydration: the seeded water habit, logs, totals and ownership. */
describe('M6-02 hydration', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clock: FakeClock;
  let clientIp = '203.0.113.1';
  const web = { 'x-client-type': 'WEB' };

  const uniqueEmail = () => `m6-02-${randomUUID()}@example.test`;
  let ipCounter = 0;
  const register = (email = uniqueEmail()) => {
    clientIp = `203.0.113.${(ipCounter = (ipCounter % 200) + 1)}`;
    return http.post('/api/v1/auth/register').set(web).send({
      email,
      displayName: 'M6-02 User',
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

  const activeUser = async (): Promise<{ id: string; token: string }> => {
    const email = uniqueEmail();
    await register(email).expect(201);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token: await tokenFromMail(email) })
      .expect(200);
    return { id: verified.body.user.id as string, token: verified.body.accessToken as string };
  };

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const summary = (token: string, date = '2026-12-02') =>
    http.get(`/api/v1/hydration-logs/summary?date=${date}`).set(web).set(auth(token)).expect(200);
  const logWater = (token: string, body: Record<string, unknown> = {}) =>
    http.post('/api/v1/hydration-logs').set(web).set(auth(token)).send(body);

  beforeAll(async () => {
    clock = new FakeClock(new Date('2026-12-02T08:00:00.000Z'));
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

  it('AC-TLS-14: water-habit check-ins write and remove a 250 ml log', async () => {
    const user = await activeUser();
    const habits = (await http.get('/api/v1/habits').set(web).set(auth(user.token)).expect(200))
      .body as {
      id: string;
      icon: string;
      frequency: string;
      scheduleMode: string;
      intervalMinutes: number | null;
      activeFrom: string | null;
      activeTo: string | null;
      dailyTarget: number;
      remindersEnabled: boolean;
      hydrationAmountMl: number | null;
      archivedAt: string | null;
    }[];
    const waterHabits = habits.filter(
      (habit) => !habit.archivedAt && habit.hydrationAmountMl !== null,
    );
    expect(waterHabits).toHaveLength(1);
    const water = waterHabits[0]!;
    expect(water).toMatchObject({
      icon: 'droplet',
      frequency: 'DAILY',
      scheduleMode: 'INTERVAL',
      intervalMinutes: 45,
      activeFrom: '09:00',
      activeTo: '22:00',
      dailyTarget: 10,
      remindersEnabled: true,
      hydrationAmountMl: 250,
    });
    expect((await summary(user.token)).body).toEqual({ totalMl: 0, count: 0 });

    await http
      .post(`/api/v1/habits/${water!.id}/check-ins`)
      .set(web)
      .set(auth(user.token))
      .send({ localDate: '2026-12-02' })
      .expect(201);
    expect((await summary(user.token)).body).toEqual({ totalMl: 250, count: 1 });

    await http
      .delete(`/api/v1/habits/${water!.id}/check-ins/2026-12-02`)
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect((await summary(user.token)).body).toEqual({ totalMl: 0, count: 0 });
  });

  it('manual logs default to 250 ml and can be deleted', async () => {
    const user = await activeUser();
    const first = await logWater(user.token, { amountMl: 300 }).expect(201);
    expect(first.body).toMatchObject({
      amountMl: 300,
      habitCheckInId: null,
      localDate: '2026-12-02',
    });
    const second = await logWater(user.token).expect(201);
    expect(second.body.amountMl).toBe(250);
    expect((await summary(user.token)).body).toEqual({ totalMl: 550, count: 2 });

    await http
      .delete(`/api/v1/hydration-logs/${first.body.id}`)
      .set(web)
      .set(auth(user.token))
      .expect(204);
    expect((await summary(user.token)).body).toEqual({ totalMl: 250, count: 1 });
  });

  it('linked logs are removed only through their check-in', async () => {
    const user = await activeUser();
    const habits = (await http.get('/api/v1/habits').set(web).set(auth(user.token)).expect(200))
      .body as { id: string; hydrationAmountMl: number | null }[];
    const water = habits.find((habit) => habit.hydrationAmountMl !== null)!;
    await http
      .post(`/api/v1/habits/${water.id}/check-ins`)
      .set(web)
      .set(auth(user.token))
      .send({ localDate: '2026-12-02' })
      .expect(201);

    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      const logs = await connection.db
        .select()
        .from(hydrationLogs)
        .where(eq(hydrationLogs.userId, user.id));
      expect(logs).toHaveLength(1);
      expect(logs[0]!.habitCheckInId).not.toBeNull();
      await http
        .delete(`/api/v1/hydration-logs/${logs[0]!.id}`)
        .set(web)
        .set(auth(user.token))
        .expect(404);
    } finally {
      await connection.close();
    }

    expect((await summary(user.token)).body).toEqual({ totalMl: 250, count: 1 });
    await http
      .delete(`/api/v1/habits/${water.id}/check-ins/2026-12-02`)
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect((await summary(user.token)).body).toEqual({ totalMl: 0, count: 0 });
  });

  it('rejects invalid amounts and dates and requires authentication', async () => {
    const user = await activeUser();
    await logWater(user.token, { amountMl: 49 }).expect(400);
    await http
      .get('/api/v1/hydration-logs/summary?date=2026-13-01')
      .set(web)
      .set(auth(user.token))
      .expect(400);
    await http.post('/api/v1/hydration-logs').set(web).send({}).expect(401);
    await http.get('/api/v1/hydration-logs/summary').set(web).expect(401);
    await http
      .delete('/api/v1/hydration-logs/00000000-0000-4000-8000-000000000000')
      .set(web)
      .expect(401);
  });

  it('hydration logs and totals are owner-scoped', async () => {
    const owner = await activeUser();
    const other = await activeUser();
    const log = await logWater(owner.token, { amountMl: 500 }).expect(201);

    expect((await summary(other.token)).body).toEqual({ totalMl: 0, count: 0 });
    await http
      .delete(`/api/v1/hydration-logs/${log.body.id}`)
      .set(web)
      .set(auth(other.token))
      .expect(404);
    expect((await summary(owner.token)).body).toEqual({ totalMl: 500, count: 1 });
  });
});
