import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import { createDb, dailyStats, focusSessions, hourlyStats } from '@fokuslah/db';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import { MailpitClient } from './fixtures/mailpit';

/** M2-05 analytics: stat recomputation, endpoints, range limits and insights. */
describe('M2-05 analytics', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clock: FakeClock;
  let clientIp = '198.19.0.1';
  let ipCounter = 0;
  const web = { 'x-client-type': 'WEB' };

  const timer = (focusMinutes: number) => ({
    preset: 'CLASSIC',
    focusMinutes,
    shortBreakMinutes: 1,
    longBreakMinutes: 5,
    cyclesBeforeLongBreak: 4,
    plannedCycles: 1,
    autoStartBreaks: true,
    autoStartFocus: true,
  });

  const monitoring = {
    components: [] as ('FACE' | 'GAZE' | 'HAND' | 'SCREEN' | 'MOBILE_PRESENCE')[],
    handSource: 'WEBCAM' as const,
    violationGraceSeconds: 10,
    autoPauseOnViolation: true,
    handIdleThresholdSeconds: 120,
    screenHeartbeatSeconds: 60,
    alertTypes: [] as ('SOUND' | 'OVERLAY')[],
  };

  const uniqueEmail = () => `m2-05-${randomUUID()}@example.test`;
  const register = (email = uniqueEmail()) => {
    clientIp = `198.19.0.${(ipCounter = (ipCounter % 200) + 1)}`;
    return http.post('/api/v1/auth/register').set(web).send({
      email,
      displayName: 'M2-05 User',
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

  const createTask = (token: string, title: string) =>
    http.post('/api/v1/tasks').set(web).set(auth(token)).send({ title }).expect(201);

  const setGoals = (token: string, goals: { daily?: number | null }) =>
    http
      .put('/api/v1/users/me/goals')
      .set(web)
      .set(auth(token))
      .send({ daily: goals.daily ?? null, weekly: null, monthly: null })
      .expect(200);

  interface SessionOptions {
    start: Date;
    minutes: number;
    taskId?: string;
  }

  const runSession = async (
    token: string,
    options: SessionOptions,
  ): Promise<{ id: string; status: string; focusSeconds: number; productiveSeconds: number }> => {
    clock.setNow(options.start);
    const created = await http
      .post('/api/v1/focus-sessions')
      .set(web)
      .set(auth(token))
      .send({
        name: 'Analytics session',
        category: 'STUDY',
        timerConfig: timer(options.minutes),
        monitoringConfig: monitoring,
        connectionId: 'host-1',
        ...(options.taskId ? { taskIds: [options.taskId], currentTaskId: options.taskId } : {}),
      })
      .expect(201);
    clock.advance(options.minutes * 60_000);
    const ended = await http
      .post(`/api/v1/focus-sessions/${created.body.id}/end`)
      .set(web)
      .set(auth(token))
      .send({})
      .expect(200);
    return {
      id: ended.body.id as string,
      status: ended.body.status as string,
      focusSeconds: ended.body.liveMetrics.focusSeconds as number,
      productiveSeconds: ended.body.liveMetrics.productiveSeconds as number,
    };
  };

  beforeAll(async () => {
    clock = new FakeClock(new Date('2026-12-01T00:00:00.000Z'));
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

  it('AC-ANL-01: daily stats equal the metrics of sessions on two local dates', async () => {
    const user = await activeUser();
    const first = await runSession(user.token, {
      start: new Date('2026-12-01T02:00:00.000Z'),
      minutes: 25,
    });
    const second = await runSession(user.token, {
      start: new Date('2026-12-02T03:00:00.000Z'),
      minutes: 15,
    });

    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      const rows = await connection.db
        .select()
        .from(dailyStats)
        .where(eq(dailyStats.userId, user.id))
        .orderBy(asc(dailyStats.localDate));
      expect(rows.map((row) => row.localDate)).toEqual(['2026-12-01', '2026-12-02']);
      expect(rows[0]?.focusSeconds).toBe(first.focusSeconds);
      expect(rows[0]?.productiveSeconds).toBe(first.productiveSeconds);
      expect(rows[0]?.sessionsCompleted).toBe(1);
      expect(rows[1]?.focusSeconds).toBe(second.focusSeconds);
      expect(rows[1]?.productiveSeconds).toBe(second.productiveSeconds);
      expect(rows[1]?.sessionsCompleted).toBe(1);
    } finally {
      await connection.close();
    }
  });

  it('AC-ANL-02: a 09:40–10:20 local session adds 20 minutes to hours 9 and 10', async () => {
    const user = await activeUser();
    await runSession(user.token, {
      start: new Date('2026-12-01T01:40:00.000Z'),
      minutes: 40,
    });

    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      const rows = await connection.db
        .select()
        .from(hourlyStats)
        .where(and(eq(hourlyStats.userId, user.id), eq(hourlyStats.localDate, '2026-12-01')))
        .orderBy(asc(hourlyStats.hour));
      expect(rows.map((row) => [row.hour, row.focusSeconds])).toEqual([
        [9, 1200],
        [10, 1200],
      ]);
    } finally {
      await connection.close();
    }
  });

  it('AC-ANL-03: a 7-day trend is continuous with zeros on empty days', async () => {
    const user = await activeUser();
    await runSession(user.token, {
      start: new Date('2026-11-26T02:00:00.000Z'),
      minutes: 10,
    });
    await runSession(user.token, {
      start: new Date('2026-11-30T02:00:00.000Z'),
      minutes: 10,
    });
    const response = await http
      .get('/api/v1/analytics/trends')
      .query({ from: '2026-11-25', to: '2026-12-01', granularity: 'DAY' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(response.body.points).toHaveLength(7);
    const nonZero = response.body.points.filter(
      (point: { focusSeconds: number }) => point.focusSeconds > 0,
    );
    expect(nonZero).toHaveLength(2);
    expect(response.body.points.map((point: { date: string }) => point.date)).toEqual([
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
    ]);

    const weekly = await http
      .get('/api/v1/analytics/trends')
      .query({ from: '2026-11-26', to: '2026-12-01', granularity: 'WEEK' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    // The week containing `from` starts on 2026-11-23; its point is clipped to 11-26.
    expect(weekly.body.points[0].date).toBe('2026-11-26');
  });

  it('AC-ANL-04: 2026-11-30T16:30Z is attributed to 2026-12-01 in Asia/Kuala_Lumpur', async () => {
    const user = await activeUser();
    const session = await runSession(user.token, {
      start: new Date('2026-11-30T16:30:00.000Z'),
      minutes: 10,
    });
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      const [row] = await connection.db
        .select({ localDate: focusSessions.localDate })
        .from(focusSessions)
        .where(eq(focusSessions.id, session.id));
      expect(row?.localDate).toBe('2026-12-01');
      const [stat] = await connection.db
        .select({ focusSeconds: dailyStats.focusSeconds })
        .from(dailyStats)
        .where(and(eq(dailyStats.userId, user.id), eq(dailyStats.localDate, '2026-12-01')));
      expect(stat?.focusSeconds).toBe(600);
    } finally {
      await connection.close();
    }
  });

  it('FR-ANL-02/05: a session crossing local midnight keeps all its hourly minutes', async () => {
    const user = await activeUser();
    // 23:30 Asia/Kuala_Lumpur on 2026-12-01 → 00:30 on 2026-12-02.
    const session = await runSession(user.token, {
      start: new Date('2026-12-01T15:30:00.000Z'),
      minutes: 60,
    });
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      const [daily] = await connection.db
        .select()
        .from(dailyStats)
        .where(and(eq(dailyStats.userId, user.id), eq(dailyStats.localDate, '2026-12-01')));
      const hours = await connection.db
        .select()
        .from(hourlyStats)
        .where(and(eq(hourlyStats.userId, user.id), eq(hourlyStats.localDate, '2026-12-01')))
        .orderBy(asc(hourlyStats.hour));
      expect(daily?.focusSeconds).toBe(session.focusSeconds);
      expect(hours.reduce((sum, row) => sum + row.focusSeconds, 0)).toBe(daily?.focusSeconds);
      expect(hours.map((row) => row.hour)).toEqual([0, 23]);
    } finally {
      await connection.close();
    }
  });

  it('AC-ANL-07: a past DAILY overview uses the fully elapsed window', async () => {
    const user = await activeUser();
    await setGoals(user.token, { daily: 60 });
    await runSession(user.token, {
      start: new Date('2026-11-30T02:00:00.000Z'),
      minutes: 10,
    });
    // Controlled clock is 2026-12-01; the requested day is fully over.
    clock.setNow(new Date('2026-12-01T02:00:00.000Z'));
    const past = await http
      .get('/api/v1/analytics/overview')
      .query({ date: '2026-11-30', period: 'DAILY' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(past.body.onTrack).toBe(false);
    expect(past.body.completionPercent).toBeCloseTo(16.7, 1);

    const future = await http
      .get('/api/v1/analytics/overview')
      .query({ date: '2026-12-05', period: 'DAILY' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(future.body.completionPercent).toBe(0);
  });

  it('FR-ANL-03: the live session contributes to the displayed goal progress', async () => {
    const user = await activeUser();
    await setGoals(user.token, { daily: 60 });
    clock.setNow(new Date('2026-12-01T02:00:00.000Z'));
    const created = await http
      .post('/api/v1/focus-sessions')
      .set(web)
      .set(auth(user.token))
      .send({
        name: 'Live session',
        category: 'STUDY',
        timerConfig: timer(25),
        monitoringConfig: monitoring,
        connectionId: 'host-1',
      })
      .expect(201);
    clock.advance(10 * 60_000);
    const overview = await http
      .get('/api/v1/analytics/overview')
      .query({ date: '2026-12-01', period: 'DAILY' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(overview.body.live.productiveSeconds).toBe(600);
    expect(overview.body.productiveSeconds).toBe(0);
    expect(overview.body.completionPercent).toBeCloseTo(16.7, 1);
    await http
      .post(`/api/v1/focus-sessions/${created.body.id}/end`)
      .set(web)
      .set(auth(user.token))
      .send({})
      .expect(200);
  });

  it('AC-ANL-05: insights are [] with fewer than three monitored sessions', async () => {
    const user = await activeUser();
    const response = await http
      .get('/api/v1/analytics/insights')
      .query({ from: '2026-11-01', to: '2026-12-01' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(response.body).toEqual([]);
  });

  it('AC-ANL-06: invalid and oversized ranges are rejected', async () => {
    const user = await activeUser();
    const invalid = await http
      .get('/api/v1/analytics/trends')
      .query({ from: '2026-12-02', to: '2026-12-01', granularity: 'DAY' })
      .set(web)
      .set(auth(user.token))
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');

    const oversized = await http
      .get('/api/v1/analytics/hours')
      .query({ from: '2025-01-01', to: '2026-12-01' })
      .set(web)
      .set(auth(user.token))
      .expect(400);
    expect(oversized.body.error.code).toBe('ANALYTICS_RANGE_TOO_LARGE');
  });

  it('AC-ANL-07: overview onTrack follows BR-GOAL-03 for a controlled clock', async () => {
    const user = await activeUser();
    await setGoals(user.token, { daily: 60 });
    await runSession(user.token, {
      start: new Date('2026-12-01T02:00:00.000Z'),
      minutes: 10,
    });
    // Local 10:00: 2 of 14 window hours elapsed → expected 8.57 productive minutes.
    clock.setNow(new Date('2026-12-01T02:00:00.000Z'));
    const early = await http
      .get('/api/v1/analytics/overview')
      .query({ date: '2026-12-01', period: 'DAILY' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(early.body.onTrack).toBe(true);
    expect(early.body.targetMinutes).toBe(60);
    expect(early.body.completionPercent).toBeCloseTo(16.7, 1);

    // Local 12:00: 4 of 14 window hours elapsed → expected 17.14 minutes; 10 is behind.
    clock.setNow(new Date('2026-12-01T04:00:00.000Z'));
    const late = await http
      .get('/api/v1/analytics/overview')
      .query({ date: '2026-12-01', period: 'DAILY' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(late.body.onTrack).toBe(false);

    await runSession(user.token, {
      start: new Date('2026-12-01T04:30:00.000Z'),
      minutes: 20,
    });
    clock.setNow(new Date('2026-12-01T05:00:00.000Z'));
    const caughtUp = await http
      .get('/api/v1/analytics/overview')
      .query({ date: '2026-12-01', period: 'DAILY' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(caughtUp.body.onTrack).toBe(true);
  });

  it('AC-ANL-08: tasks analytics sums 30 + 20 productive minutes for task T', async () => {
    const user = await activeUser();
    const task = await createTask(user.token, 'Task T');
    await runSession(user.token, {
      start: new Date('2026-12-01T01:00:00.000Z'),
      minutes: 30,
      taskId: task.body.id as string,
    });
    await runSession(user.token, {
      start: new Date('2026-12-01T02:00:00.000Z'),
      minutes: 20,
      taskId: task.body.id as string,
    });
    const response = await http
      .get('/api/v1/analytics/tasks')
      .query({ from: '2026-12-01', to: '2026-12-01' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    const item = response.body.tasks.find(
      (entry: { taskId: string }) => entry.taskId === task.body.id,
    );
    expect(item?.productiveSeconds).toBe(3000);
    expect(item?.focusSeconds).toBe(3000);
  });

  it('FR-ANL-06: distraction breakdown counts sources and targets', async () => {
    const user = await activeUser();
    clock.setNow(new Date('2026-12-01T02:00:00.000Z'));
    // Ingestion only accepts FACE_ABSENT for sessions configured to monitor FACE.
    await http
      .post('/api/v1/users/me/consents')
      .set(web)
      .set(auth(user.token))
      .send({ type: 'CAMERA_MONITORING' })
      .expect(204);
    const created = await http
      .post('/api/v1/focus-sessions')
      .set(web)
      .set(auth(user.token))
      .send({
        name: 'Distracted session',
        category: 'STUDY',
        timerConfig: timer(30),
        monitoringConfig: { ...monitoring, components: ['FACE'] },
        connectionId: 'host-1',
      })
      .expect(201);
    const startedAt = new Date('2026-12-01T02:05:00.000Z').toISOString();
    clock.advance(5 * 60_000);
    clock.advance(60_000);
    await http
      .post(`/api/v1/focus-sessions/${created.body.id}/distractions`)
      .set(web)
      .set(auth(user.token))
      .send({
        connectionId: 'host-1',
        events: [
          {
            id: randomUUID(),
            kind: 'VIOLATION',
            source: 'FACE_ABSENT',
            startedAt,
            endedAt: new Date('2026-12-01T02:06:00.000Z').toISOString(),
            endReason: 'RECOVERED',
            category: 'SOCIAL_MEDIA',
            target: 'instagram.com',
          },
        ],
      })
      .expect(200);
    clock.advance(24 * 60_000);
    await http
      .post(`/api/v1/focus-sessions/${created.body.id}/end`)
      .set(web)
      .set(auth(user.token))
      .send({})
      .expect(200);

    // Test-only shortcut: mark the ended session monitored so the §4.1 average
    // is exercised without real camera calibration (BR-MON-15).
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      await connection.db
        .update(focusSessions)
        .set({ isMonitored: true })
        .where(eq(focusSessions.id, created.body.id));
    } finally {
      await connection.close();
    }

    const response = await http
      .get('/api/v1/analytics/distractions')
      .query({ from: '2026-12-01', to: '2026-12-01' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(response.body.bySource).toEqual([{ source: 'FACE_ABSENT', count: 1, seconds: 60 }]);
    expect(response.body.topTargets[0]).toEqual({
      target: 'instagram.com',
      count: 1,
      intercepts: 0,
    });
    expect(response.body.avgTimeToFirstViolationSeconds).toBe(300);
    expect(response.body.violationsPerFocusHour).toBe(2);
  });
});
