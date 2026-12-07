import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { createDb, dailyStats, distractionEvents, tasks as tasksTable } from '@fokuslah/db';
import { and, eq } from 'drizzle-orm';
import { AI_PROVIDER, type AiProvider } from '../src/infrastructure/ai/ai-provider';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import {
  REALTIME_SESSION_HANDLER,
  type RealtimeSessionHandler,
} from '../src/infrastructure/realtime/realtime-session.handler';
import { SessionWatchdogService } from '../src/modules/focus-sessions/session-watchdog.service';
import { MailpitClient } from './fixtures/mailpit';
import { seedPendingPasswordAccount } from './fixtures/legacy-password-account';

/** M2-03 focus sessions: commands, metrics, realtime hosting and the watchdog. */
describe('M2-03 focus sessions', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clock: FakeClock;
  let clientIp = '198.18.0.1';
  const web = { 'x-client-type': 'WEB' };

  const monitoring = {
    components: [] as ('FACE' | 'GAZE' | 'HAND' | 'SCREEN' | 'MOBILE_PRESENCE')[],
    handSource: 'WEBCAM' as const,
    violationGraceSeconds: 10,
    autoPauseOnViolation: true,
    handIdleThresholdSeconds: 120,
    screenHeartbeatSeconds: 60,
    alertTypes: [] as ('SOUND' | 'OVERLAY')[],
  };

  const timer = (overrides: Record<string, unknown> = {}) => ({
    preset: 'CLASSIC',
    focusMinutes: 5,
    shortBreakMinutes: 1,
    longBreakMinutes: 5,
    cyclesBeforeLongBreak: 4,
    plannedCycles: 1,
    autoStartBreaks: true,
    autoStartFocus: true,
    ...overrides,
  });

  const uniqueEmail = () => `m2-03-${randomUUID()}@example.test`;
  let ipCounter = 0;
  const seedPending = (email = uniqueEmail()) => {
    clientIp = `198.18.0.${(ipCounter = (ipCounter % 200) + 1)}`;
    return seedPendingPasswordAccount(app, {
      email,
      displayName: 'M2-03 User',
      password: 'focus1234',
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
    await seedPending(email);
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

  const start = (token: string, overrides: Record<string, unknown> = {}, expected = 201) => {
    return http
      .post('/api/v1/focus-sessions')
      .set(web)
      .set(auth(token))
      .send({
        name: 'Study',
        category: 'STUDY',
        timerConfig: timer(),
        monitoringConfig: monitoring,
        connectionId: 'host-1',
        ...overrides,
      })
      .expect(expected);
  };

  const command = (
    token: string,
    id: string,
    action: string,
    body: Record<string, unknown> = {},
    expected = 200,
  ) =>
    http
      .post(`/api/v1/focus-sessions/${id}/${action}`)
      .set(web)
      .set(auth(token))
      .send(body)
      .expect(expected);

  const cameraConsent = (token: string) =>
    http
      .post('/api/v1/users/me/consents')
      .set(web)
      .set(auth(token))
      .send({ type: 'CAMERA_MONITORING' })
      .expect(204);

  const withCamera = { monitoringConfig: { ...monitoring, components: ['FACE', 'HAND'] } };

  const advance = (
    token: string,
    id: string,
    expectedPhase: string,
    expectedCycle: number,
    expected = 200,
  ) =>
    command(
      token,
      id,
      'advance',
      {
        expectedPhase,
        expectedCycle,
        connectionId: 'host-1',
      },
      expected,
    );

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

  it('CR-0049: passes stored details for selected owner tasks and rejects another owner before AI', async () => {
    const user = await activeUser();
    const other = await activeUser();
    const make = (token: string, title: string, notes?: string) =>
      http.post('/api/v1/tasks').set(web).set(auth(token)).send({ title, notes }).expect(201);
    const detail = await make(user.token, 'Implement traversal', 'Handle the empty tree.');
    const plain = await make(user.token, 'Run tests');
    const foreign = await make(other.token, 'Not shared', 'Another owner’s notes.');
    const ai = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'generateJson').mockResolvedValue({
      object: {
        name: 'Traversal',
        category: 'STUDY',
        description: 'Implement and test traversal.',
      },
      inputTokens: 0,
      outputTokens: 0,
    });
    const run = (ids: string[], status: number) =>
      http
        .post('/api/v1/focus-sessions/generate')
        .set(web)
        .set(auth(user.token))
        .send({ taskIds: ids })
        .expect(status);
    try {
      await run([plain.body.id, detail.body.id], 200);
      expect(ai).toHaveBeenCalledWith(
        expect.objectContaining({
          reasoningEffort: 'high',
          data: {
            tasks: [
              { title: 'Run tests', priority: 'MEDIUM', dueDate: null },
              {
                title: 'Implement traversal',
                notes: 'Handle the empty tree.',
                priority: 'MEDIUM',
                dueDate: null,
              },
            ],
          },
        }),
      );
      await run([detail.body.id, foreign.body.id], 404);
      expect(ai).toHaveBeenCalledTimes(1);
    } finally {
      ai.mockRestore();
    }
  });

  it('AC-SES-01: a second start returns 409 with the active session id', async () => {
    const user = await activeUser();
    const first = await start(user.token);
    const second = await start(user.token, {}, 409);
    expect(second.body.error.code).toBe('SESSION_ALREADY_ACTIVE');
    expect(second.body.error.details.sessionId).toBe(first.body.id);
    await command(user.token, first.body.id, 'end');
  });

  it('AC-SES-13: validates task limit, task status and the current task', async () => {
    const user = await activeUser();
    const tasks: string[] = [];
    for (let index = 0; index < 6; index += 1) {
      tasks.push((await createTask(user.token, `Task ${index}`)).body.id as string);
    }
    const tooMany = await start(user.token, { taskIds: tasks, currentTaskId: tasks[0] }, 400);
    expect(tooMany.body.error.code).toBe('SESSION_TASK_LIMIT');

    const done = tasks[0]!;
    await http
      .patch(`/api/v1/tasks/${done}`)
      .set(web)
      .set(auth(user.token))
      .send({ status: 'DONE' })
      .expect(200);
    const invalid = await start(user.token, { taskIds: [done], currentTaskId: done }, 400);
    expect(invalid.body.error.code).toBe('SESSION_TASK_INVALID');

    const noCurrent = await start(user.token, { taskIds: [tasks[1]!] }, 400);
    expect(noCurrent.body.error.code).toBe('SESSION_TASK_INVALID');

    const draftId = randomUUID();
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      await connection.db.insert(tasksTable).values({
        id: draftId,
        userId: user.id,
        title: 'Planner draft',
        status: 'DRAFT',
        source: 'AI',
        sortOrder: 1000,
      });
    } finally {
      await connection.close();
    }
    const draft = await start(user.token, { taskIds: [draftId], currentTaskId: draftId }, 400);
    expect(draft.body.error.code).toBe('SESSION_TASK_INVALID');
  });

  it('AC-SES-15: a session from a task block marks it DONE when completed', async () => {
    const user = await activeUser();
    const task = (await createTask(user.token, 'Block task')).body.id as string;
    const other = (await createTask(user.token, 'Other task')).body.id as string;
    const { body: block } = await http
      .post('/api/v1/task-blocks')
      .set(web)
      .set(auth(user.token))
      .send({
        taskId: task,
        startsAt: '2026-12-01T08:00:00.000Z',
        endsAt: '2026-12-01T08:30:00.000Z',
      })
      .expect(201);

    const wrong = await start(
      user.token,
      { taskIds: [other], currentTaskId: other, taskBlockId: block.id },
      400,
    );
    expect(wrong.body.error.code).toBe('SESSION_TASK_INVALID');

    const created = await start(user.token, {
      taskIds: [task],
      currentTaskId: task,
      taskBlockId: block.id,
    });
    clock.advance(300_000);
    const completed = await advance(user.token, created.body.id, 'FOCUS', 1);
    expect(completed.body.status).toBe('COMPLETED');

    const view = await http
      .get('/api/v1/calendar?from=2026-12-01&to=2026-12-01')
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(view.body.taskBlocks[0].status).toBe('DONE');
  });

  it('AC-SES-02: paused time is excluded and two clients agree on remaining time', async () => {
    const user = await activeUser();
    const created = await start(user.token, { timerConfig: timer({ plannedCycles: 2 }) });
    clock.advance(100_000);
    const paused = await command(user.token, created.body.id, 'pause');
    const elapsedAtPause = paused.body.phaseElapsedSeconds as number;
    clock.advance(60_000);
    const resumed = await command(user.token, created.body.id, 'resume');
    expect(resumed.body.phaseElapsedSeconds).toBe(elapsedAtPause);

    const [one, two] = await Promise.all([
      http
        .get(`/api/v1/focus-sessions/${created.body.id}`)
        .query({ connectionId: 'host-1' })
        .set(web)
        .set(auth(user.token))
        .expect(200),
      http
        .get(`/api/v1/focus-sessions/${created.body.id}`)
        .query({ connectionId: 'other-device' })
        .set(web)
        .set(auth(user.token))
        .expect(200),
    ]);
    expect(one.body.session.serverTime).toBe(two.body.session.serverTime);
    expect(one.body.session.phaseElapsedSeconds).toBe(two.body.session.phaseElapsedSeconds);
    await command(user.token, created.body.id, 'end');
  });

  it('AC-SES-03: early advance is rejected and a duplicate advance is a no-op', async () => {
    const user = await activeUser();
    const created = await start(user.token, {
      timerConfig: timer({ focusMinutes: 10, plannedCycles: 2 }),
    });

    const early = await advance(user.token, created.body.id, 'FOCUS', 1, 409);
    expect(early.body.error.code).toBe('SESSION_PHASE_NOT_DUE');

    clock.advance(600_000);
    const first = await advance(user.token, created.body.id, 'FOCUS', 1);
    expect(first.body.currentPhase).toBe('SHORT_BREAK');
    expect(first.body.currentCycle).toBe(1);

    const duplicate = await advance(user.token, created.body.id, 'FOCUS', 1);
    expect(duplicate.body.currentPhase).toBe('SHORT_BREAK');
    expect(duplicate.body.currentCycle).toBe(1);
    await command(user.token, created.body.id, 'end');
  });

  it('AC-SES-04: cycle sequence completes without a long break after the last focus', async () => {
    const user = await activeUser();
    const created = await start(user.token, {
      timerConfig: timer({
        plannedCycles: 2,
        cyclesBeforeLongBreak: 2,
        shortBreakMinutes: 1,
        longBreakMinutes: 5,
      }),
    });

    clock.advance(300_000);
    const breakOne = await advance(user.token, created.body.id, 'FOCUS', 1);
    expect(breakOne.body.currentPhase).toBe('SHORT_BREAK');

    clock.advance(60_000);
    const focusTwo = await advance(user.token, created.body.id, 'SHORT_BREAK', 1);
    expect(focusTwo.body.currentPhase).toBe('FOCUS');
    expect(focusTwo.body.currentCycle).toBe(2);

    clock.advance(300_000);
    const completed = await advance(user.token, created.body.id, 'FOCUS', 2);
    expect(completed.body.status).toBe('COMPLETED');
    expect(completed.body.endReason).toBe('PLANNED_CYCLES_DONE');
  });

  it('AC-SES-05: autoStartBreaks=false waits at a phase boundary and break time does not count', async () => {
    const user = await activeUser();
    const created = await start(user.token, {
      timerConfig: timer({ autoStartBreaks: false, plannedCycles: 2 }),
    });

    clock.advance(300_000);
    const boundary = await advance(user.token, created.body.id, 'FOCUS', 1);
    expect(boundary.body.currentPhase).toBe('SHORT_BREAK');
    expect(boundary.body.runState).toBe('PAUSED');
    expect(boundary.body.pauseReason).toBe('PHASE_BOUNDARY');

    clock.advance(120_000);
    const stillPaused = await http
      .get(`/api/v1/focus-sessions/${created.body.id}`)
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(stillPaused.body.session.phaseElapsedSeconds).toBe(0);

    await command(user.token, created.body.id, 'resume');
    clock.advance(10_000);
    const pausedAgain = await command(user.token, created.body.id, 'pause');
    expect(pausedAgain.body.phaseElapsedSeconds).toBe(10);
    await command(user.token, created.body.id, 'end');
  });

  it('AC-SES-06: the fifth 15-minute extension is rejected', async () => {
    const user = await activeUser();
    const created = await start(user.token);
    for (let index = 0; index < 4; index += 1) {
      const extended = await command(user.token, created.body.id, 'extend', { minutes: 15 });
      expect(extended.body.phasePlannedSeconds).toBe(300 + (index + 1) * 900);
    }
    const limited = await command(user.token, created.body.id, 'extend', { minutes: 15 }, 400);
    expect(limited.body.error.code).toBe('SESSION_EXTENSION_LIMIT');
    await command(user.token, created.body.id, 'end');
  });

  it('AC-SES-07: completing 40% aborts while 60% completes', async () => {
    const user = await activeUser();

    const aborted = await start(user.token);
    clock.advance(120_000);
    const stoppedEarly = await command(user.token, aborted.body.id, 'end');
    expect(stoppedEarly.body.status).toBe('ABORTED');

    const completed = await start(user.token);
    clock.advance(180_000);
    const stoppedLate = await command(user.token, completed.body.id, 'end');
    expect(stoppedLate.body.status).toBe('COMPLETED');
  });

  it('registerHost confirms only the owning socket of an active session', async () => {
    const user = await activeUser();
    const {
      body: { id },
    } = await start(user.token);
    const handler = app.get<RealtimeSessionHandler>(REALTIME_SESSION_HANDLER);
    expect(await handler.registerHost(user.id, 'host-1', id)).toBe(true);
    expect(await handler.registerHost(user.id, 'other-live-socket', id)).toBe(false);
    expect(await handler.registerHost(randomUUID(), 'foreign-socket', id)).toBe(false);
    expect(await handler.registerHost(user.id, 'host-1', randomUUID())).toBe(false);
    await handler.releaseHost(user.id, 'host-1');
    expect(await handler.registerHost(user.id, 'next-socket', id)).toBe(true);
  });

  it('AC-SES-08: the watchdog pauses HOST_LOST and notifies the owner', async () => {
    const user = await activeUser();
    const created = await start(user.token);
    const handler = app.get<RealtimeSessionHandler>(REALTIME_SESSION_HANDLER);
    const heartbeatAt = clock.now();
    await handler.heartbeat(user.id, 'host-1', created.body.id);

    clock.advance(130_000);
    await app.get(SessionWatchdogService).run(clock.now());

    const detail = await http
      .get(`/api/v1/focus-sessions/${created.body.id}`)
      .query({ connectionId: 'host-1' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(detail.body.session.runState).toBe('PAUSED');
    expect(detail.body.session.pauseReason).toBe('HOST_LOST');
    expect(detail.body.session.runStateChangedAt).toBe(heartbeatAt.toISOString());

    const notifications = await http
      .get('/api/v1/notifications')
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(
      notifications.body.items.some(
        (item: { type: string; params: { sessionId: string } }) =>
          item.type === 'SESSION_HOST_LOST' && item.params.sessionId === created.body.id,
      ),
    ).toBe(true);
  });

  it('AC-SES-09: distraction upserts are idempotent and closing a violation updates metrics', async () => {
    const user = await activeUser();
    await cameraConsent(user.token);
    const created = await start(user.token, withCamera);
    const id = randomUUID();
    const startedAt = clock.now().toISOString();
    // Generic focus ingress is not an alternate path around browser / Android gates.
    for (const [kind, source] of [
      ['INTERCEPT', 'FACE_ABSENT'],
      ['VIOLATION', 'BLOCKED_SITE'],
      ['VIOLATION', 'BLOCKED_APP'],
    ]) {
      const rejected = await command(
        user.token,
        created.body.id,
        'distractions',
        {
          connectionId: 'host-1',
          events: [{ id: randomUUID(), kind, source, startedAt, endedAt: startedAt }],
        },
        400,
      );
      expect(rejected.body.error.code).toBe('VALIDATION_FAILED');
    }
    const post = (body: Record<string, unknown>) =>
      command(user.token, created.body.id, 'distractions', {
        connectionId: 'host-1',
        events: [{ id, kind: 'VIOLATION', source: 'FACE_ABSENT', startedAt, ...body }],
      });

    const first = await post({});
    expect(first.body.accepted).toBe(1);
    expect(first.body.metrics.violationCount).toBe(1);
    expect(first.body.metrics.violationSeconds).toBe(0);

    const duplicate = await post({});
    expect(duplicate.body.accepted).toBe(1);
    expect(duplicate.body.metrics.violationCount).toBe(1);

    clock.advance(60_000);
    const closed = await post({
      endedAt: clock.now().toISOString(),
      endReason: 'RECOVERED',
    });
    expect(closed.body.metrics.violationSeconds).toBe(60);
    expect(closed.body.metrics.recoveryCount).toBe(1);

    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      const rows = await connection.db
        .select()
        .from(distractionEvents)
        .where(and(eq(distractionEvents.sessionId, created.body.id), eq(distractionEvents.id, id)));
      expect(rows).toHaveLength(1);
    } finally {
      await connection.close();
    }
    await command(user.token, created.body.id, 'end');
    const late = {
      id,
      kind: 'VIOLATION',
      source: 'FACE_ABSENT',
      startedAt,
      endedAt: clock.now().toISOString(),
      endReason: 'RECOVERED',
    };
    await command(
      user.token,
      created.body.id,
      'distractions',
      {
        connectionId: 'observer',
        events: [late],
      },
      403,
    );
    for (const source of ['DISTRACTING_SITE', 'GAZE_OUT_OF_RANGE']) {
      await command(
        user.token,
        created.body.id,
        'distractions',
        {
          connectionId: 'host-1',
          events: [{ ...late, source }],
        },
        400,
      );
    }
    expect(
      (
        await command(user.token, created.body.id, 'distractions', {
          connectionId: 'host-1',
          events: [late],
        })
      ).body.accepted,
    ).toBe(1);
  });

  it('AC-SES-14: switching the current task at 900 s attributes 900 s / 600 s', async () => {
    const user = await activeUser();
    const taskA = (await createTask(user.token, 'Task A')).body.id as string;
    const taskB = (await createTask(user.token, 'Task B')).body.id as string;
    const created = await start(user.token, {
      taskIds: [taskA, taskB],
      currentTaskId: taskA,
      timerConfig: timer({ focusMinutes: 25 }),
    });

    clock.advance(900_000);
    const switched = await command(user.token, created.body.id, 'current-task', { taskId: taskB });
    expect(switched.body.currentTaskId).toBe(taskB);

    clock.advance(600_000);
    const finished = await advance(user.token, created.body.id, 'FOCUS', 1);
    expect(finished.body.status).toBe('COMPLETED');
    expect(finished.body.liveMetrics.perTask).toEqual([
      { taskId: taskA, focusSeconds: 900, productiveSeconds: 900 },
      { taskId: taskB, focusSeconds: 600, productiveSeconds: 600 },
    ]);

    const tasks = await http.get('/api/v1/tasks').set(web).set(auth(user.token)).expect(200);
    const totals = new Map(
      tasks.body.items.map((task: { id: string; productiveSecondsTotal: number }) => [
        task.id,
        task.productiveSecondsTotal,
      ]),
    );
    expect(totals.get(taskA)).toBe(900);
    expect(totals.get(taskB)).toBe(600);
  });

  it('AC-SES-10: vector V9 matches the shared expected values through the API', async () => {
    const user = await activeUser();
    await cameraConsent(user.token);
    const taskA = (await createTask(user.token, 'V9 A')).body.id as string;
    const taskB = (await createTask(user.token, 'V9 B')).body.id as string;
    const created = await start(user.token, {
      ...withCamera,
      taskIds: [taskA, taskB],
      currentTaskId: taskA,
      timerConfig: timer({ focusMinutes: 25 }),
    });
    const violationId = randomUUID();
    const distraction = (body: Record<string, unknown>) =>
      command(user.token, created.body.id, 'distractions', {
        connectionId: 'host-1',
        events: [
          {
            id: violationId,
            kind: 'VIOLATION',
            source: 'FACE_ABSENT',
            startedAt: clock.now().toISOString(),
            ...body,
          },
        ],
      });

    clock.advance(800_000);
    const openedAt = clock.now().toISOString();
    await distraction({ startedAt: openedAt });
    clock.advance(100_000);
    await command(user.token, created.body.id, 'current-task', { taskId: taskB });
    clock.advance(100_000);
    await distraction({
      startedAt: openedAt,
      endedAt: clock.now().toISOString(),
      endReason: 'RECOVERED',
    });
    clock.advance(500_000);

    const finished = await advance(user.token, created.body.id, 'FOCUS', 1);
    const metrics = finished.body.liveMetrics;
    expect(metrics.focusSeconds).toBe(1500);
    expect(metrics.violationSeconds).toBe(200);
    expect(metrics.productiveSeconds).toBe(1300);
    expect(metrics.productivityPercent).toBe(86.7);
    expect(metrics.perTask).toEqual([
      { taskId: taskA, focusSeconds: 900, productiveSeconds: 800 },
      { taskId: taskB, focusSeconds: 600, productiveSeconds: 500 },
    ]);
  });

  it('AC-SES-10: vectors V1–V8 match the shared expected values through the API', async () => {
    const user = await activeUser();
    await cameraConsent(user.token);
    const startMonitored = (token: string, overrides: Record<string, unknown>) =>
      start(token, { ...withCamera, ...overrides });
    const sessionTimer = timer({ focusMinutes: 25 });
    const postViolation = (
      id: string,
      body: Record<string, unknown>,
      sessionId: string,
    ): ReturnType<typeof command> =>
      command(user.token, sessionId, 'distractions', {
        connectionId: 'host-1',
        events: [{ id, kind: 'VIOLATION', source: 'FACE_ABSENT', ...body }],
      });
    const openAt = (id: string, sessionId: string, startedAt = clock.now().toISOString()) =>
      postViolation(id, { startedAt }, sessionId);
    const closeAt = (id: string, sessionId: string, startedAt: string) =>
      postViolation(
        id,
        { startedAt, endedAt: clock.now().toISOString(), endReason: 'RECOVERED' },
        sessionId,
      );

    const assertMetrics = (
      body: { liveMetrics: Record<string, unknown> },
      expected: {
        focusSeconds: number;
        violationSeconds: number;
        productiveSeconds: number;
        productivityPercent: number | null;
      },
    ) => {
      expect(body.liveMetrics.focusSeconds).toBe(expected.focusSeconds);
      expect(body.liveMetrics.violationSeconds).toBe(expected.violationSeconds);
      expect(body.liveMetrics.productiveSeconds).toBe(expected.productiveSeconds);
      expect(body.liveMetrics.productivityPercent).toBe(expected.productivityPercent);
    };

    // V1: focus runs 0–1500, no violations.
    const v1 = await startMonitored(user.token, { timerConfig: sessionTimer });
    clock.advance(1_500_000);
    assertMetrics((await advance(user.token, v1.body.id, 'FOCUS', 1)).body, {
      focusSeconds: 1500,
      violationSeconds: 0,
      productiveSeconds: 1500,
      productivityPercent: 100,
    });

    // V2: violation 600–720 without auto-pause.
    const v2 = await startMonitored(user.token, { timerConfig: sessionTimer });
    const v2Id = randomUUID();
    clock.advance(600_000);
    const v2Start = clock.now().toISOString();
    await openAt(v2Id, v2.body.id, v2Start);
    clock.advance(120_000);
    await closeAt(v2Id, v2.body.id, v2Start);
    clock.advance(780_000);
    assertMetrics((await advance(user.token, v2.body.id, 'FOCUS', 1)).body, {
      focusSeconds: 1500,
      violationSeconds: 120,
      productiveSeconds: 1380,
      productivityPercent: 92,
    });

    // V3: auto-pause 610–720 freezes the countdown but stays focus time.
    const v3 = await startMonitored(user.token, { timerConfig: sessionTimer });
    const v3Id = randomUUID();
    clock.advance(600_000);
    const v3Start = clock.now().toISOString();
    await openAt(v3Id, v3.body.id, v3Start);
    clock.advance(10_000);
    await command(user.token, v3.body.id, 'auto-pause', {
      connectionId: 'host-1',
      distractionEventId: v3Id,
    });
    clock.advance(110_000);
    await closeAt(v3Id, v3.body.id, v3Start);
    await command(user.token, v3.body.id, 'auto-resume', { connectionId: 'host-1' });
    clock.advance(890_000);
    assertMetrics((await advance(user.token, v3.body.id, 'FOCUS', 1)).body, {
      focusSeconds: 1610,
      violationSeconds: 120,
      productiveSeconds: 1490,
      productivityPercent: 92.5,
    });

    // V4: manual pause 300–600; 1500 s of focus over 1800 s.
    const v4 = await startMonitored(user.token, { timerConfig: sessionTimer });
    clock.advance(300_000);
    await command(user.token, v4.body.id, 'pause');
    clock.advance(300_000);
    await command(user.token, v4.body.id, 'resume');
    clock.advance(1_200_000);
    assertMetrics((await advance(user.token, v4.body.id, 'FOCUS', 1)).body, {
      focusSeconds: 1500,
      violationSeconds: 0,
      productiveSeconds: 1500,
      productivityPercent: 100,
    });

    // V5: overlapping sources count their union once.
    const v5 = await startMonitored(user.token, { timerConfig: sessionTimer });
    const faceId = randomUUID();
    const phoneId = randomUUID();
    clock.advance(100_000);
    const faceStart = clock.now().toISOString();
    await openAt(faceId, v5.body.id, faceStart);
    clock.advance(30_000);
    const phoneStart = clock.now().toISOString();
    await command(user.token, v5.body.id, 'distractions', {
      connectionId: 'host-1',
      events: [{ id: phoneId, kind: 'VIOLATION', source: 'PHONE_IN_HAND', startedAt: phoneStart }],
    });
    clock.advance(30_000);
    await closeAt(faceId, v5.body.id, faceStart);
    clock.advance(30_000);
    await closeAt(phoneId, v5.body.id, phoneStart);
    clock.advance(1_310_000);
    assertMetrics((await advance(user.token, v5.body.id, 'FOCUS', 1)).body, {
      focusSeconds: 1500,
      violationSeconds: 90,
      productiveSeconds: 1410,
      productivityPercent: 94,
    });

    // V6: a violation during the following break never counts.
    const v6 = await startMonitored(user.token, {
      timerConfig: timer({ focusMinutes: 25, plannedCycles: 2 }),
    });
    clock.advance(1_500_000);
    await advance(user.token, v6.body.id, 'FOCUS', 1);
    clock.advance(50_000);
    const breakStart = clock.now().toISOString();
    const v6Id = randomUUID();
    await openAt(v6Id, v6.body.id, breakStart);
    clock.advance(50_000);
    await closeAt(v6Id, v6.body.id, breakStart);
    const v6Ended = await command(user.token, v6.body.id, 'end');
    assertMetrics(v6Ended.body, {
      focusSeconds: 1500,
      violationSeconds: 0,
      productiveSeconds: 1500,
      productivityPercent: 100,
    });

    // V7: a manual pause closes the violation, so only 250–300 counts.
    const v7 = await startMonitored(user.token, { timerConfig: sessionTimer });
    const v7Id = randomUUID();
    clock.advance(250_000);
    const v7Start = clock.now().toISOString();
    await openAt(v7Id, v7.body.id, v7Start);
    clock.advance(50_000);
    await command(user.token, v7.body.id, 'pause');
    clock.advance(200_000);
    await command(user.token, v7.body.id, 'resume');
    clock.advance(1_200_000);
    assertMetrics((await advance(user.token, v7.body.id, 'FOCUS', 1)).body, {
      focusSeconds: 1500,
      violationSeconds: 50,
      productiveSeconds: 1450,
      productivityPercent: 96.7,
    });

    // V8: ending at 0 s focus.
    const v8 = await startMonitored(user.token, { timerConfig: sessionTimer });
    const v8Ended = await command(user.token, v8.body.id, 'end');
    expect(v8Ended.body.status).toBe('ABORTED');
    assertMetrics(v8Ended.body, {
      focusSeconds: 0,
      violationSeconds: 0,
      productiveSeconds: 0,
      productivityPercent: null,
    });
  }, 15_000);

  it('AC-SES-11: ending updates daily_stats and goal progress', async () => {
    const user = await activeUser();
    await http
      .put('/api/v1/users/me/goals')
      .set(web)
      .set(auth(user.token))
      .send({ daily: 15, weekly: null, monthly: null })
      .expect(200);

    const created = await start(user.token);
    clock.advance(300_000);
    const finished = await command(user.token, created.body.id, 'end');
    expect(finished.body.status).toBe('COMPLETED');

    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      const [stat] = await connection.db
        .select()
        .from(dailyStats)
        .where(and(eq(dailyStats.userId, user.id), eq(dailyStats.localDate, '2026-12-01')));
      expect(stat).toMatchObject({
        focusSeconds: 300,
        productiveSeconds: 300,
        sessionsCompleted: 1,
        sessionsAborted: 0,
      });
    } finally {
      await connection.close();
    }

    const summary = await http
      .get(`/api/v1/focus-sessions/${created.body.id}/summary`)
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(summary.body.metrics.focusSeconds).toBe(300);
    expect(summary.body.goals.daily).toMatchObject({
      targetMinutes: 15,
      productiveSeconds: 300,
    });
    expect(summary.body.goals.weekly).toBeNull();
  });

  it('AC-SES-12: claiming the host moves isHost without creating a session', async () => {
    const user = await activeUser();
    const created = await start(user.token);

    const claimed = await command(user.token, created.body.id, 'claim-host', {
      connectionId: 'host-2',
    });
    expect(claimed.body.isHost).toBe(true);

    const other = await http
      .get('/api/v1/focus-sessions/active')
      .query({ connectionId: 'host-1' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    const owner = await http
      .get('/api/v1/focus-sessions/active')
      .query({ connectionId: 'host-2' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(owner.body.session.isHost).toBe(true);
    expect(other.body.session.isHost).toBe(false);
    expect(owner.body.session.id).toBe(created.body.id);
    await command(user.token, created.body.id, 'end');
  });

  it('AC-SES-16: a quick-added task has createdInSessionId and stays out of the selection', async () => {
    const user = await activeUser();
    const selected = (await createTask(user.token, 'Selected')).body.id as string;
    const created = await start(user.token, {
      taskIds: [selected],
      currentTaskId: selected,
    });

    const quick = await http
      .post('/api/v1/tasks')
      .set(web)
      .set(auth(user.token))
      .send({ title: 'Quick task', createdInSessionId: created.body.id })
      .expect(201);
    expect(quick.body.createdInSessionId).toBe(created.body.id);

    const list = await http
      .get('/api/v1/tasks')
      .query({ createdInSessionId: created.body.id })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(list.body.items.map((task: { id: string }) => task.id)).toContain(quick.body.id);

    const detail = await http
      .get(`/api/v1/focus-sessions/${created.body.id}`)
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(detail.body.session.tasks.map((task: { taskId: string }) => task.taskId)).not.toContain(
      quick.body.id,
    );
    await command(user.token, created.body.id, 'end');
  });

  it('hides another user session behind 404 and requires the host to advance', async () => {
    const owner = await activeUser();
    const stranger = await activeUser();
    const created = await start(owner.token);

    await http
      .get(`/api/v1/focus-sessions/${created.body.id}`)
      .set(web)
      .set(auth(stranger.token))
      .expect(404);
    await command(stranger.token, created.body.id, 'pause', {}, 404);

    const notHost = await command(
      owner.token,
      created.body.id,
      'advance',
      { expectedPhase: 'FOCUS', expectedCycle: 1, connectionId: 'other-device' },
      403,
    );
    expect(notHost.body.error.code).toBe('SESSION_NOT_HOST');
    await command(owner.token, created.body.id, 'end');
  });
});
