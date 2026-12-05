import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import { MailpitClient } from './fixtures/mailpit';

/** M6-01 habits: cadence, check-ins, schedules, ownership and stats. */
describe('M6-01 habits', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clock: FakeClock;
  let clientIp = '203.0.113.1';
  const web = { 'x-client-type': 'WEB' };

  const uniqueEmail = () => `m6-01-${randomUUID()}@example.test`;
  let ipCounter = 0;
  const register = (email = uniqueEmail()) => {
    clientIp = `203.0.113.${(ipCounter = (ipCounter % 200) + 1)}`;
    return http.post('/api/v1/auth/register').set(web).send({
      email,
      displayName: 'M6-01 User',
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
  const createHabit = (token: string, body: Record<string, unknown>) =>
    http.post('/api/v1/habits').set(web).set(auth(token)).send(body);
  const checkIn = (token: string, id: string, localDate?: string, clientRequestId?: string) =>
    http
      .post(`/api/v1/habits/${id}/check-ins`)
      .set(web)
      .set(auth(token))
      .send({
        ...(localDate ? { localDate } : {}),
        ...(clientRequestId ? { clientRequestId } : {}),
      });

  const daily = (name = 'Read') => ({
    name,
    icon: 'target',
    frequency: 'DAILY',
    scheduleMode: 'TIME_OF_DAY',
    reminderTimes: ['07:00'],
    dailyTarget: 1,
  });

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

  it('AC-TLS-04: daily streak counts today and the two previous days', async () => {
    clock.setNow(new Date('2026-12-02T08:00:00.000Z'));
    const user = await activeUser();
    const habit = (await createHabit(user.token, daily()).expect(201)).body;
    for (const date of ['2026-11-30', '2026-12-01', '2026-12-02']) {
      await checkIn(user.token, habit.id, date).expect(201);
    }
    const stats = (
      await http.get('/api/v1/habits').set(web).set(auth(user.token)).expect(200)
    ).body.find((row: { id: string }) => row.id === habit.id);
    expect(stats.currentStreak).toBe(3);
    expect(stats.longestStreak).toBe(3);

    await http
      .delete(`/api/v1/habits/${habit.id}/check-ins/2026-12-01`)
      .set(web)
      .set(auth(user.token))
      .expect(200);
    const after = (
      await http.get('/api/v1/habits').set(web).set(auth(user.token)).expect(200)
    ).body.find((row: { id: string }) => row.id === habit.id);
    expect(after.currentStreak).toBe(1);
  });

  it('AC-TLS-05: weekly streak counts completed weeks and ignores the open one', async () => {
    clock.setNow(new Date('2026-02-16T08:00:00.000Z'));
    const user = await activeUser();
    const habit = (
      await createHabit(user.token, {
        name: 'Gym',
        icon: 'flame',
        frequency: 'WEEKLY',
        timesPerWeek: 3,
        remindersEnabled: false,
        reminderTimes: [],
      }).expect(201)
    ).body;
    for (const date of ['2026-02-16', '2026-02-17', '2026-02-18']) {
      clock.setNow(new Date(`${date}T08:00:00.000Z`));
      await checkIn(user.token, habit.id, date).expect(201);
    }
    for (const date of ['2026-02-23', '2026-02-24', '2026-02-25']) {
      clock.setNow(new Date(`${date}T08:00:00.000Z`));
      await checkIn(user.token, habit.id, date).expect(201);
    }
    clock.setNow(new Date('2026-03-02T08:00:00.000Z'));
    await checkIn(user.token, habit.id, '2026-03-02').expect(201);
    const stats = (
      await http.get('/api/v1/habits').set(web).set(auth(user.token)).expect(200)
    ).body.find((row: { id: string }) => row.id === habit.id);
    expect(stats.currentStreak).toBe(2);
  });

  it('AC-TLS-10: monthly streak counts completed months and ignores the open one', async () => {
    clock.setNow(new Date('2026-01-02T08:00:00.000Z'));
    const user = await activeUser();
    const habit = (
      await createHabit(user.token, {
        name: 'Deep clean',
        icon: 'home',
        frequency: 'MONTHLY',
        timesPerMonth: 4,
        remindersEnabled: false,
        reminderTimes: [],
      }).expect(201)
    ).body;
    for (const date of ['2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05']) {
      clock.setNow(new Date(`${date}T08:00:00.000Z`));
      await checkIn(user.token, habit.id, date).expect(201);
    }
    for (const date of ['2026-02-02', '2026-02-03', '2026-02-04', '2026-02-05']) {
      clock.setNow(new Date(`${date}T08:00:00.000Z`));
      await checkIn(user.token, habit.id, date).expect(201);
    }
    clock.setNow(new Date('2026-03-02T08:00:00.000Z'));
    await checkIn(user.token, habit.id, '2026-03-02').expect(201);
    const stats = (
      await http.get('/api/v1/habits').set(web).set(auth(user.token)).expect(200)
    ).body.find((row: { id: string }) => row.id === habit.id);
    expect(stats.currentStreak).toBe(2);
  });

  it('AC-TLS-06: tomorrow and old check-ins are rejected', async () => {
    clock.setNow(new Date('2026-12-02T08:00:00.000Z'));
    const user = await activeUser();
    const habit = (await createHabit(user.token, daily('Tomorrow')).expect(201)).body;
    await checkIn(user.token, habit.id, '2026-12-03').expect(400);
    await checkIn(user.token, habit.id, '2026-11-24').expect(400);
  });

  it('AC-TLS-11/12: fixed and interval schedules validate and persist', async () => {
    const user = await activeUser();
    const fixed = await createHabit(user.token, {
      ...daily('Fixed'),
      reminderTimes: ['07:00', '19:00'],
    }).expect(201);
    expect(fixed.body.reminderTimes).toEqual(['07:00', '19:00']);

    const interval = await createHabit(user.token, {
      ...daily('Water'),
      scheduleMode: 'INTERVAL',
      reminderTimes: [],
      intervalMinutes: 30,
      activeFrom: '09:00',
      activeTo: '22:00',
      dailyTarget: 3,
    }).expect(201);
    expect(interval.body.intervalMinutes).toBe(30);
    expect(interval.body.activeFrom).toBe('09:00');

    await createHabit(user.token, {
      ...daily('Bad window'),
      scheduleMode: 'INTERVAL',
      reminderTimes: [],
      intervalMinutes: 30,
      activeFrom: '22:00',
      activeTo: '09:00',
    }).expect(400);
    await createHabit(user.token, {
      name: 'Weekly reminder',
      icon: 'calendar',
      frequency: 'WEEKLY',
      timesPerWeek: 3,
      remindersEnabled: true,
      reminderTimes: ['07:00'],
    }).expect(400);
  });

  it('FR-TLS-12: range history returns sequences and per-day counts', async () => {
    const user = await activeUser();
    const habit = (await createHabit(user.token, daily('History')).expect(201)).body;
    await checkIn(user.token, habit.id, '2026-12-01').expect(201);
    await checkIn(user.token, habit.id, '2026-12-02').expect(201);
    const second = await checkIn(user.token, habit.id, '2026-12-02').expect(201);
    expect(second.body.today.count).toBe(2);
    expect(second.body.recentCheckIns).toContainEqual({ localDate: '2026-12-02', count: 2 });
    const rows = (
      await http
        .get(`/api/v1/habits/${habit.id}/check-ins?from=2026-11-28&to=2026-12-02`)
        .set(web)
        .set(auth(user.token))
        .expect(200)
    ).body as { sequence: number }[];
    expect(rows.map((row) => row.sequence)).toEqual([1, 1, 2]);
  });

  it('check-in retries are idempotent and delete removes the latest occurrence', async () => {
    const user = await activeUser();
    const habit = (await createHabit(user.token, daily('Retry')).expect(201)).body;
    await checkIn(user.token, habit.id, '2026-12-02', 'request-1').expect(201);
    const retry = await checkIn(user.token, habit.id, '2026-12-02', 'request-1').expect(201);
    expect(retry.body.today.count).toBe(1);
    await checkIn(user.token, habit.id, '2026-12-02').expect(201);
    const removed = await http
      .delete(`/api/v1/habits/${habit.id}/check-ins/2026-12-02`)
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(removed.body.today.count).toBe(1);
  });

  it('archived habits are hidden by default and visible on request', async () => {
    const user = await activeUser();
    const habit = (await createHabit(user.token, daily('Archive me')).expect(201)).body;
    await http
      .patch(`/api/v1/habits/${habit.id}`)
      .set(web)
      .set(auth(user.token))
      .send({ archived: true })
      .expect(200);
    const active = (await http.get('/api/v1/habits').set(web).set(auth(user.token)).expect(200))
      .body as { id: string; hydrationAmountMl: number | null }[];
    expect(active.map((row) => row.id)).not.toContain(habit.id);
    expect(active).toHaveLength(1);
    expect(active[0]!.hydrationAmountMl).toBe(250);
    const all = (
      await http
        .get('/api/v1/habits?includeArchived=true')
        .set(web)
        .set(auth(user.token))
        .expect(200)
    ).body as { id: string }[];
    expect(all.map((row) => row.id)).toEqual(expect.arrayContaining([habit.id]));
    expect(all).toHaveLength(2);
  });

  it('FR-TLS-11: habits keep their description through create, list and update', async () => {
    const user = await activeUser();
    const created = (
      await createHabit(user.token, {
        ...daily('Walk'),
        description: 'A short walk after lunch.',
      }).expect(201)
    ).body as { id: string; description: string };
    expect(created.description).toBe('A short walk after lunch.');

    const list = (await http.get('/api/v1/habits').set(web).set(auth(user.token)).expect(200))
      .body as { id: string; description: string }[];
    expect(list.find((row) => row.id === created.id)?.description).toBe(
      'A short walk after lunch.',
    );

    const updated = (
      await http
        .patch(`/api/v1/habits/${created.id}`)
        .set(web)
        .set(auth(user.token))
        .send({ description: 'Ten minutes, outside.' })
        .expect(200)
    ).body as { description: string };
    expect(updated.description).toBe('Ten minutes, outside.');
  });

  it('habits are owner-scoped', async () => {
    const owner = await activeUser();
    const other = await activeUser();
    const habit = (await createHabit(owner.token, daily('Private')).expect(201)).body;
    await http
      .get(`/api/v1/habits/${habit.id}/check-ins?from=2026-12-01&to=2026-12-02`)
      .set(web)
      .set(auth(other.token))
      .expect(404);
    await checkIn(other.token, habit.id, '2026-12-02').expect(404);
    await http
      .delete(`/api/v1/habits/${habit.id}/check-ins/2026-12-02`)
      .set(web)
      .set(auth(other.token))
      .expect(404);
    await http
      .patch(`/api/v1/habits/${habit.id}`)
      .set(web)
      .set(auth(other.token))
      .send({ name: 'Stolen' })
      .expect(404);
    await http.delete(`/api/v1/habits/${habit.id}`).set(web).set(auth(other.token)).expect(404);
  });
});
