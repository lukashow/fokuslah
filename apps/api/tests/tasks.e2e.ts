import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { createDb, focusSessionTasks, focusSessions, taskBlocks } from '@fokuslah/db';
import { eq } from 'drizzle-orm';
import { AI_PROVIDER, type AiProvider } from '../src/infrastructure/ai/ai-provider';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import { MailpitClient } from './fixtures/mailpit';
import { seedPendingPasswordAccount } from './fixtures/legacy-password-account';

/** M2-02 tasks: ordering, completion, block cancellation and the session task panel. */
describe('M2-02 tasks', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clientIp = '203.0.113.1';
  const web = { 'x-client-type': 'WEB' };

  const uniqueEmail = () => `m2-02-${randomUUID()}@example.test`;
  let ipCounter = 0;
  const seedPending = (email = uniqueEmail()) => {
    clientIp = `203.0.113.${(ipCounter = (ipCounter % 200) + 1)}`;
    return seedPendingPasswordAccount(app, {
      email,
      displayName: 'M2-02 User',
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

  beforeAll(async () => {
    const clock = new FakeClock(new Date('2026-12-01T08:00:00.000Z'));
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

  it('CR-0049: accepts optional details and rejects oversized notes before AI dispatch', async () => {
    const user = await activeUser();
    const ai = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'generateJson').mockResolvedValue({
      object: { priority: 'HIGH', estimatedMinutes: 45 },
      inputTokens: 0,
      outputTokens: 0,
    });
    const run = (body: object, status: number) =>
      http.post('/api/v1/tasks/fill').set(web).set(auth(user.token)).send(body).expect(status);
    try {
      const result = await run({ title: 'Write', notes: 'Outline two examples.' }, 200);
      expect(result.body).toEqual({ priority: 'HIGH', estimatedMinutes: 45 });
      expect(ai).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: { title: 'Write', notes: 'Outline two examples.' },
          reasoningEffort: 'high',
        }),
      );
      await run({ title: 'Write' }, 200);
      expect(ai).toHaveBeenLastCalledWith(expect.objectContaining({ data: { title: 'Write' } }));
      await run({ title: 'Write', notes: 'a'.repeat(5001) }, 400);
      expect(ai).toHaveBeenCalledTimes(2);
    } finally {
      ai.mockRestore();
    }
  });

  it('AC-TLS-01: reordering persists the new order', async () => {
    const user = await activeUser();
    const first = await createTask(user.token, 'First');
    const second = await createTask(user.token, 'Second');
    const third = await createTask(user.token, 'Third');

    const initial = await http.get('/api/v1/tasks').set(web).set(auth(user.token)).expect(200);
    expect(initial.body.items.map((task: { title: string }) => task.title)).toEqual([
      'First',
      'Second',
      'Third',
    ]);

    await http
      .post('/api/v1/tasks/reorder')
      .set(web)
      .set(auth(user.token))
      .send({ ids: [third.body.id, first.body.id, second.body.id] })
      .expect(204);

    const reloaded = await http.get('/api/v1/tasks').set(web).set(auth(user.token)).expect(200);
    expect(reloaded.body.items.map((task: { title: string }) => task.title)).toEqual([
      'Third',
      'First',
      'Second',
    ]);
  });

  it('AC-TLS-02: DONE sets completedAt and cancels future planned blocks; reopening clears it', async () => {
    const user = await activeUser();
    const task = await createTask(user.token, 'Write report');

    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      await connection.db.insert(taskBlocks).values({
        userId: user.id,
        taskId: task.body.id,
        startsAt: new Date('2026-12-02T09:00:00.000Z'),
        endsAt: new Date('2026-12-02T09:45:00.000Z'),
        status: 'PLANNED',
        source: 'USER',
        outsideAvailability: false,
      });
    } finally {
      await connection.close();
    }

    const done = await http
      .patch(`/api/v1/tasks/${task.body.id}`)
      .set(web)
      .set(auth(user.token))
      .send({ status: 'DONE' })
      .expect(200);
    expect(done.body.completedAt).toEqual(expect.any(String));

    const check = createDb(process.env.DATABASE_URL as string);
    try {
      const [block] = await check.db
        .select()
        .from(taskBlocks)
        .where(eq(taskBlocks.taskId, task.body.id));
      expect(block?.status).toBe('CANCELLED');
    } finally {
      await check.close();
    }

    const reopened = await http
      .patch(`/api/v1/tasks/${task.body.id}`)
      .set(web)
      .set(auth(user.token))
      .send({ status: 'TODO' })
      .expect(200);
    expect(reopened.body.completedAt).toBeNull();
  });

  it('AC-TLS-03: the panel returns the selected task first, then due items without duplicates', async () => {
    const user = await activeUser();
    const selected = await createTask(user.token, 'Selected task');
    const overdue = await createTask(user.token, 'Overdue task');
    const today = await createTask(user.token, 'Today task');
    const undated = await createTask(user.token, 'Undated task');

    const duePatch = (id: string, dueDate: string) =>
      http
        .patch(`/api/v1/tasks/${id}`)
        .set(web)
        .set(auth(user.token))
        .send({ dueDate })
        .expect(200);
    await duePatch(overdue.body.id, '2026-11-30');
    await duePatch(today.body.id, '2026-12-01');

    const sessionId = randomUUID();
    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      await connection.db.insert(focusSessions).values({
        id: sessionId,
        userId: user.id,
        name: 'Panel session',
        category: 'STUDY',
        intendedActivity: 'Study',
        timerConfig: {
          preset: 'CLASSIC',
          focusMinutes: 25,
          shortBreakMinutes: 5,
          longBreakMinutes: 15,
          cyclesBeforeLongBreak: 4,
          plannedCycles: 4,
          autoStartBreaks: true,
          autoStartFocus: false,
        },
        monitoringConfig: {
          components: [],
          handSource: 'WEBCAM',
          violationGraceSeconds: 10,
          autoPauseOnViolation: true,
          handIdleThresholdSeconds: 120,
          screenHeartbeatSeconds: 60,
          alertTypes: ['SOUND'],
        },
        isMonitored: false,
        currentTaskId: selected.body.id,
        status: 'ACTIVE',
        currentPhase: 'FOCUS',
        currentCycle: 1,
        runState: 'RUNNING',
        phaseStartedAt: new Date('2026-12-01T08:00:00.000Z'),
        phasePlannedSeconds: 1500,
        phaseElapsedSeconds: 0,
        runStateChangedAt: new Date('2026-12-01T08:00:00.000Z'),
        startedAt: new Date('2026-12-01T08:00:00.000Z'),
        localDate: '2026-12-01',
      });
      await connection.db.insert(focusSessionTasks).values({
        sessionId,
        taskId: selected.body.id,
        taskTitleSnapshot: 'Selected task',
        addedAt: new Date('2026-12-01T08:00:00.000Z'),
      });
    } finally {
      await connection.close();
    }

    const panel = await http
      .get(`/api/v1/tasks/panel?sessionId=${sessionId}`)
      .set(web)
      .set(auth(user.token))
      .expect(200);

    expect(panel.body.selected.map((task: { title: string }) => task.title)).toEqual([
      'Selected task',
    ]);
    expect(panel.body.selected[0].current).toBe(true);
    const dueTitles = panel.body.dueTodayOrOverdue.map((task: { title: string }) => task.title);
    expect(dueTitles).toEqual(['Overdue task', 'Today task']);
    expect(dueTitles).not.toContain('Selected task');
    const allIds = [
      ...panel.body.dueTodayOrOverdue.map((task: { id: string }) => task.id),
      ...panel.body.undated.map((task: { id: string }) => task.id),
    ];
    expect(new Set(allIds).size).toBe(allIds.length);
    expect(panel.body.undated.map((task: { title: string }) => task.title)).toContain(
      'Undated task',
    );
    expect(panel.body.undated.map((task: { id: string }) => task.id)).not.toContain(
      selected.body.id,
    );
    void undated;
  });

  it('FR-TLS-02: reordering a filtered list keeps the other tasks and their order', async () => {
    const user = await activeUser();
    const ids: Record<string, string> = {};
    for (const title of ['A', 'B', 'C', 'D']) {
      ids[title] = (await createTask(user.token, `Filtered ${title}`)).body.id as string;
    }
    await http
      .patch(`/api/v1/tasks/${ids.B}`)
      .set(web)
      .set(auth(user.token))
      .send({ status: 'DONE' })
      .expect(200);

    const open = await http.get('/api/v1/tasks').set(web).set(auth(user.token)).expect(200);
    expect(open.body.items.map((task: { title: string }) => task.title)).toEqual([
      'Filtered A',
      'Filtered C',
      'Filtered D',
    ]);

    await http
      .post('/api/v1/tasks/reorder')
      .set(web)
      .set(auth(user.token))
      .send({ ids: [ids.D, ids.A, ids.C] })
      .expect(204);
    await http
      .patch(`/api/v1/tasks/${ids.B}`)
      .set(web)
      .set(auth(user.token))
      .send({ status: 'TODO' })
      .expect(200);

    const all = await http.get('/api/v1/tasks').set(web).set(auth(user.token)).expect(200);
    expect(all.body.items.map((task: { title: string }) => task.title)).toEqual([
      'Filtered D',
      'Filtered A',
      'Filtered C',
      'Filtered B',
    ]);
    const orders = all.body.items.map((task: { sortOrder: number }) => task.sortOrder);
    expect(new Set(orders).size).toBe(orders.length);
  });

  it('FR-TLS-03: search treats % and _ literally', async () => {
    const user = await activeUser();
    for (const title of ['100% done', '100x done', 'under_score', 'underXscore']) {
      await createTask(user.token, title);
    }
    const percent = await http
      .get('/api/v1/tasks')
      .query({ search: '100%' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(percent.body.items.map((task: { title: string }) => task.title)).toEqual(['100% done']);
    const underscore = await http
      .get('/api/v1/tasks')
      .query({ search: 'under_' })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(underscore.body.items.map((task: { title: string }) => task.title)).toEqual([
      'under_score',
    ]);
  });

  it('paginates past the first page of 20 tasks', async () => {
    const user = await activeUser();
    for (let index = 0; index < 25; index += 1) {
      await createTask(user.token, `Paged ${String(index).padStart(2, '0')}`);
    }
    const first = await http
      .get('/api/v1/tasks')
      .query({ page: 1, limit: 20 })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    const second = await http
      .get('/api/v1/tasks')
      .query({ page: 2, limit: 20 })
      .set(web)
      .set(auth(user.token))
      .expect(200);
    expect(first.body.items).toHaveLength(20);
    expect(first.body.page).toMatchObject({ page: 1, limit: 20, total: 25, totalPages: 2 });
    expect(second.body.items).toHaveLength(5);
    expect(second.body.page.page).toBe(2);
    expect(second.body.items[0].title).toBe('Paged 20');
  });

  it("returns 404 for another user's task, session panel and reorder ids", async () => {
    const owner = await activeUser();
    const stranger = await activeUser();
    const task = await createTask(owner.token, 'Owner only');

    await http.get(`/api/v1/tasks/${task.body.id}`).set(web).set(auth(stranger.token)).expect(404);
    await http
      .get(`/api/v1/tasks/panel?sessionId=${randomUUID()}`)
      .set(web)
      .set(auth(stranger.token))
      .expect(404);
    await http
      .post('/api/v1/tasks/reorder')
      .set(web)
      .set(auth(stranger.token))
      .send({ ids: [task.body.id] })
      .expect(404);
  });

  it('rejects another user and an unauthenticated caller', async () => {
    const owner = await activeUser();
    const stranger = await activeUser();
    const task = await createTask(owner.token, 'Private');

    await http
      .patch(`/api/v1/tasks/${task.body.id}`)
      .set(web)
      .set(auth(stranger.token))
      .send({ title: 'Stolen' })
      .expect(404);
    await http.get('/api/v1/tasks').set(web).expect(401);
  });
});
