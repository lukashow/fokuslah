import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { mkdtemp, readdir, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { pinoHttp } from 'pino-http';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aiUsage,
  focusSessions,
  focusSessionTasks,
  screenChecks,
  userPreferences,
  users,
  type Database,
} from '@fokuslah/db';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { API_ENV, type ApiEnv } from '../src/config/env';
import { logOptions } from '../src/common/logging';
import { configureHttp } from '../src/http';
import { DB } from '../src/infrastructure/database/database.module';
import { AI_PROVIDER, type AiProvider } from '../src/infrastructure/ai/ai-provider';
import { buildScreenPrompt } from '../src/infrastructure/ai/prompts/screen-relevance.v2';
import { AuthTokenService } from '../src/modules/auth/auth-token.service';
import { FocusSessionsRepository } from '../src/modules/focus-sessions/focus-sessions.repository';
import { FocusSessionsService } from '../src/modules/focus-sessions/focus-sessions.service';
import { ScreenSessionAccessRepository } from '../src/modules/screen-monitoring/screen-session-access.repository';
import { BROWSER_ONLY_CONSENT_VERSION, CONSENT_VERSION } from '@fokuslah/shared';
import { ScreenBinding } from '../src/modules/screen-monitoring/screen-binding';
import { ScreenPairing } from '../src/modules/screen-monitoring/screen-pairing';
import { RealtimeEmitter } from '../src/infrastructure/realtime/realtime-emitter';
import { SCREEN_INVALIDATIONS } from '../src/infrastructure/realtime/screen-invalidation';
import { QuotaRepository } from '../src/infrastructure/ai/quota.repository';
import { REDIS } from '../src/infrastructure/redis/redis.module';
import type Redis from 'ioredis';
import { screenFixture, syntheticJpeg } from './fixtures/screen-check';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}

describe('screen checks: real multipart, database and metered mock provider', () => {
  const now = new Date('2026-01-01T00:00:00.000Z'),
    clock = new FakeClock(now),
    lines: string[] = [];
  let app: NestExpressApplication,
    db: Database,
    http: ReturnType<typeof request>,
    fixture: Awaited<ReturnType<typeof screenFixture>>,
    tokens: AuthTokenService;
  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = m.createNestApplication<NestExpressApplication>({ logger: false });
    app.use(
      pinoHttp(logOptions({ ...app.get<ApiEnv>(API_ENV), LOG_LEVEL: 'info' }), {
        write: (line: string) => lines.push(line),
      }),
    );
    configureHttp(app);
    await app.init();
    db = app.get(DB);
    tokens = app.get(AuthTokenService);
    http = request(app.getHttpServer());
  });
  afterAll(async () => app?.close());
  const ownedFixtures = new Set<string>();
  const makeFixture = async () => {
    const f = await screenFixture(db, tokens, now);
    ownedFixtures.add(f.id);
    return f;
  };
  beforeEach(async () => {
    clock.setNow(now);
    fixture = await makeFixture();
    lines.length = 0;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    // Leave no synthetic ACTIVE session for subsequent watchdog suites or later runs.
    for (const id of ownedFixtures) {
      await db.delete(users).where(and(eq(users.id, id), eq(users.email, id + '@example.test')));
    }
    ownedFixtures.clear();
  });
  const auth = () => ({ Authorization: 'Bearer ' + fixture.token, 'x-client-type': 'WEB' });
  const path = () => '/api/v1/focus-sessions/' + fixture.sessionId + '/screen-checks';
  const ready = () => {
    const c = new AbortController();
    vi.spyOn(app.get(ScreenBinding), 'require').mockImplementation(
      async (userId: string, auth: string | undefined, conn: string | undefined) =>
        (userId === fixture.id && auth === fixture.authSessionId && conn === fixture.host
          ? { eligibleSince: now, signal: c.signal, recheck: async () => true }
          : Promise.reject(new Error('lease denied'))) as never,
    );
    return c;
  };
  const upload = (
    image = syntheticJpeg,
    mime = 'image/jpeg',
    sessionId = fixture.sessionId,
    host = fixture.host,
    capturedAt = clock.now().toISOString(),
  ) =>
    http
      .post('/api/v1/screen-checks')
      .query({ connectionId: host })
      .set(auth())
      .field('sessionId', sessionId)
      .field('capturedAt', capturedAt)
      .attach('image', image, { filename: 'private-canary.jpg', contentType: mime });

  const issueLease = async () => {
    const emitter = app.get(RealtimeEmitter);
    vi.spyOn(emitter, 'hasScreenSocket').mockResolvedValue(true);
    vi.spyOn(emitter, 'screenReply').mockImplementation(async (_host, _event, request) => ({
      requestId: request.requestId,
      ok: true,
    }));
    const grant = await app.get(ScreenPairing).issueBrowserOnly(
      {
        id: fixture.id,
        authSessionId: fixture.authSessionId,
        clientType: 'WEB',
        socket: fixture.host,
      },
      fixture.sessionId,
    );
    expect(grant?.leaseId).toBeTruthy();
  };

  it('regression: a real stored lease accepts earlier capture but rejects pre-lease evidence', async () => {
    clock.advance(1000);
    await issueLease();
    const earlier = now.toISOString();
    const capturedAt = clock.now().toISOString();
    clock.advance(115);
    const provider = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'classifyScreen');
    const send = (at: string) =>
      upload(syntheticJpeg, 'image/jpeg', fixture.sessionId, fixture.host, at);
    await send(earlier).expect(409);
    expect(provider).not.toHaveBeenCalled();
    const accepted = await send(capturedAt).expect(201);
    expect(accepted.body).toMatchObject({ checkedAt: capturedAt, relevance: 'IRRELEVANT' });
    expect(provider).toHaveBeenCalledTimes(1);
    expect((await http.get(path()).set(auth()).expect(200)).body).toHaveLength(1);
  });

  it('regression: owner revocation published while waiting for quota prevents dispatch', async () => {
    await issueLease();
    const quota = app.get(QuotaRepository);
    const day = quota.localDate.bind(quota);
    const entered = deferred<undefined>();
    const release = deferred<undefined>();
    vi.spyOn(quota, 'localDate').mockImplementationOnce(async (...args) => {
      entered.resolve(undefined);
      await release.promise;
      return day(...args);
    });
    const provider = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'classifyScreen');
    const result = upload().then((response) => response);
    try {
      expect(
        await Promise.race([
          entered.promise.then(() => 'quota'),
          result.then(() => 'early response'),
        ]),
      ).toBe('quota');
      await db
        .update(userPreferences)
        .set({ screenConsentAt: null })
        .where(eq(userPreferences.userId, fixture.id));
      await app
        .get<Redis>(REDIS)
        .publish(SCREEN_INVALIDATIONS, JSON.stringify([fixture.id, 'base']));
    } finally {
      release.resolve(undefined);
    }
    expect((await result).status).toBeGreaterThanOrEqual(400);
    expect(provider).not.toHaveBeenCalled();
    expect((await http.get(path()).set(auth()).expect(200)).body).toEqual([]);
  });

  it('regression: published revocation aborts a provider that is already running', async () => {
    await issueLease();
    const entered = deferred<AbortSignal>();
    const provider = app.get<AiProvider>(AI_PROVIDER);
    const classify = provider.classifyScreen.bind(provider);
    vi.spyOn(provider, 'classifyScreen').mockImplementationOnce(async (input) => {
      if (!input.signal) throw new Error('Expected a cancellation signal');
      entered.resolve(input.signal);
      await new Promise<void>((resolve) =>
        input.signal?.addEventListener('abort', () => resolve(), { once: true }),
      );
      return classify(input);
    });
    const result = upload().then((response) => response);
    const signal = await Promise.race([entered.promise, result.then(() => undefined)]);
    expect(signal).toBeDefined();
    await db
      .update(userPreferences)
      .set({ screenConsentAt: null })
      .where(eq(userPreferences.userId, fixture.id));
    await app.get<Redis>(REDIS).publish(SCREEN_INVALIDATIONS, JSON.stringify([fixture.id, 'base']));
    await expect.poll(() => signal?.aborted, { timeout: 3000 }).toBe(true);
    expect((await result).status).toBeGreaterThanOrEqual(400);
    expect((await http.get(path()).set(auth()).expect(200)).body).toEqual([]);
  });

  it('regression: legacy SCREEN history remains readable but uploads require the session grant', async () => {
    const [session] = await db
      .select()
      .from(focusSessions)
      .where(eq(focusSessions.id, fixture.sessionId));
    expect(session?.monitoringConfig.browserOnlyConsentVersion).toBe(BROWSER_ONLY_CONSENT_VERSION);
    const { browserOnlyConsentVersion: _version, ...legacy } = session!.monitoringConfig;
    await db
      .update(focusSessions)
      .set({ monitoringConfig: legacy })
      .where(eq(focusSessions.id, fixture.sessionId));
    ready();
    await upload().expect(422);
    await http.get(path()).set(auth()).expect(200);
  });

  it('regression: a technical screen closure needs explicit recovery by the host', async () => {
    await issueLease();
    const route = '/api/v1/focus-sessions/' + fixture.sessionId;
    const id = randomUUID(),
      startedAt = clock.now().toISOString();
    const event = { id, kind: 'VIOLATION', source: 'SCREEN_IRRELEVANT', startedAt };
    await http
      .post(route + '/distractions')
      .set(auth())
      .send({ connectionId: fixture.host, events: [event] })
      .expect(200);
    await http
      .post(route + '/auto-pause')
      .set(auth())
      .send({ connectionId: fixture.host, distractionEventId: id })
      .expect(200);
    const resume = (connectionId: string) =>
      http
        .post(route + '/resume')
        .set(auth())
        .query({ connectionId });
    await resume(fixture.host).expect(409);
    clock.advance(1000);
    await http
      .post(route + '/distractions')
      .set(auth())
      .send({
        connectionId: fixture.host,
        events: [{ ...event, endedAt: clock.now().toISOString(), endReason: 'SESSION_PAUSED' }],
      })
      .expect(200);
    expect((await http.get(route).set(auth()).expect(200)).body.session.runState).toBe(
      'AUTO_PAUSED',
    );
    await resume(randomUUID()).expect(403);
    expect((await resume(fixture.host).expect(200)).body.runState).toBe('RUNNING');
  });

  it('AC-SCR-24 (api): browser-only lease release closes open evidence once; only explicit ready Resume restarts', async () => {
    const service = app.get(FocusSessionsService);
    await issueLease();
    const p = {
      id: randomUUID(),
      userId: fixture.id,
      connectionId: fixture.host,
      sessionId: fixture.sessionId,
    };
    await service.pause(p.userId, p.sessionId, p.connectionId);
    const [paused] = await db.select().from(focusSessions).where(eq(focusSessions.id, p.sessionId));
    expect(paused).toMatchObject({ runState: 'PAUSED', pauseReason: 'USER' });
    // CR-0024: no extension loss receipts exist; a resumed session runs on.
    const resumed = await service.resume(
      p.userId,
      p.sessionId,
      p.connectionId,
      fixture.authSessionId,
    );
    expect(resumed).toMatchObject({ runState: 'RUNNING' });
  });

  it('AC-SCR-08: tab relay needs the current host, SCREEN focus and current base consent; enrichment is separate', async () => {
    const access = new ScreenSessionAccessRepository(db);
    expect(await access.observe(fixture.id, fixture.host)).toEqual({
      sessionId: fixture.sessionId,
    });
    expect(await access.observe(fixture.id, randomUUID())).toBeNull();
    expect(await access.observe(randomUUID(), fixture.host)).toBeNull();
    const where = eq(focusSessions.id, fixture.sessionId);
    await db.update(focusSessions).set({ currentPhase: 'SHORT_BREAK' }).where(where);
    expect(await access.observe(fixture.id, fixture.host)).toBeNull();
    await db.update(focusSessions).set({ currentPhase: 'FOCUS' }).where(where);
    await db
      .update(userPreferences)
      .set({ screenConsentVersion: 'old' })
      .where(eq(userPreferences.userId, fixture.id));
    expect(await access.observe(fixture.id, fixture.host)).toBeNull();
  });

  it('AC-SCR-15 (CR-0024): no tab context ever reaches the prompt or logs; classification is image-only', async () => {
    ready();
    const classify = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'classifyScreen');
    await db
      .update(userPreferences)
      .set({
        browserEnrichmentConsentAt: now,
        browserEnrichmentConsentVersion: CONSENT_VERSION,
      })
      .where(eq(userPreferences.userId, fixture.id));
    const r = await upload().expect(201);
    const withContext = classify.mock.calls[0]?.[0].context;
    expect(buildScreenPrompt(withContext).text).not.toContain('wikipedia.org');
    expect(JSON.stringify(r.body)).not.toContain('wikipedia.org');
    expect(
      JSON.stringify(
        await db.select().from(screenChecks).where(eq(screenChecks.userId, fixture.id)),
      ),
    ).not.toContain('/wiki/:article');
    expect(lines.join('')).not.toContain('wikipedia.org');
  });
  it('AC-SCR-03: rejects over-limit, PNG and MIME-spoofed images before AI', async () => {
    ready();
    const classify = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'classifyScreen');
    for (const req of [
      upload(Buffer.alloc(2 * 1024 * 1024)),
      upload(Buffer.from([137, 80, 78, 71]), 'image/png'),
      upload(Buffer.from('not a JPEG')),
    ]) {
      const r = await req.expect(400);
      expect(r.body.error.code).toBe('SCREEN_IMAGE_INVALID');
    }
    expect(classify).not.toHaveBeenCalled();
  });

  it('AC-SCR-15 (CR-0024): consent revoked during the provider call discards result and charge', async () => {
    ready();
    const provider = app.get<AiProvider>(AI_PROVIDER);
    const orig = provider.classifyScreen.bind(provider);
    vi.spyOn(provider, 'classifyScreen').mockImplementation(async (input) => {
      await db
        .update(userPreferences)
        .set({ screenConsentAt: null, screenConsentVersion: null })
        .where(eq(userPreferences.userId, fixture.id));
      return orig(input);
    });
    expect((await upload().expect(422)).body.error.code).toBe('MONITORING_CONSENT_REQUIRED');
    const status = await http.get('/api/v1/screen-monitoring/status').set(auth()).expect(200);
    expect(status.body.usedToday).toBe(0);
    expect(
      await db.select().from(screenChecks).where(eq(screenChecks.userId, fixture.id)),
    ).toHaveLength(0);
  });
  it('AC-SCR-04: classifies in request memory, wipes bytes, and returns metadata only to the owner', async () => {
    ready();
    const provider = app.get<AiProvider>(AI_PROVIDER);
    let seen: Uint8Array | undefined;
    const original = provider.classifyScreen.bind(provider);
    vi.spyOn(provider, 'classifyScreen').mockImplementation((input) => {
      seen = input.image;
      return original(input);
    });
    const scratch = await mkdtemp(join(tmpdir(), 'screen-privacy-'));
    try {
      for (const k of ['TEMP', 'TMP', 'TMPDIR']) vi.stubEnv(k, scratch);
      const storage = app.get<ApiEnv>(API_ENV).FILE_STORAGE_DIR;
      const before = await readdir(storage, { recursive: true });
      const disk = vi.spyOn(fs, 'createWriteStream');
      const r = await upload().expect('Cache-Control', 'no-store').expect(201);
      expect(r.body).toMatchObject({ relevance: 'IRRELEVANT', quota: { used: 1, limit: 600 } });
      expect(seen?.every((byte) => byte === 0)).toBe(true);
      const history = await http
        .get(path())
        .set(auth())
        .expect('Cache-Control', 'no-store')
        .expect(200);
      expect(history.body).toHaveLength(1);
      expect(Object.keys(history.body[0]).sort()).toEqual(
        [
          'id',
          'sessionId',
          'checkedAt',
          'relevance',
          'category',
          'confidence',
          'reasonCode',
          'latencyMs',
          'provider',
          'model',
        ].sort(),
      );
      expect(disk).not.toHaveBeenCalled();
      expect(await readdir(scratch)).toEqual([]);
      expect(await readdir(storage, { recursive: true })).toEqual(before);
      expect(lines.length).toBeGreaterThan(0);
      for (const s of [
        'private-canary',
        syntheticJpeg.toString('base64').slice(0, 20),
        '[mock:irrelevant]',
        '"buffer"',
        '"image"',
      ])
        expect(lines.join('')).not.toContain(s);
    } finally {
      vi.unstubAllEnvs();
      await rmdir(scratch);
    }
  });
  it('AC-SCR-05: final success charges once; failure and the 601st call do not write verdicts', async () => {
    ready();
    const day = '2026-01-01';
    await db
      .insert(aiUsage)
      .values({ userId: fixture.id, localDate: day, feature: 'SCREEN_CHECK', count: 599 });
    await db
      .update(focusSessions)
      .set({ intendedActivity: '[mock:error]' })
      .where(eq(focusSessions.id, fixture.sessionId));
    await upload().expect(502);
    await db
      .update(focusSessions)
      .set({ intendedActivity: 'Math' })
      .where(eq(focusSessions.id, fixture.sessionId));
    const r = await upload().expect('Cache-Control', 'no-store').expect(201);
    expect(r.body.quota.used).toBe(600);
    clock.advance(5000);
    expect((await upload().expect(429)).body.error.code).toBe('AI_QUOTA_EXCEEDED');
    const st = await http
      .get('/api/v1/screen-monitoring/status')
      .set(auth())
      .expect('Cache-Control', 'no-store')
      .expect(200);
    expect(st.body.usedToday).toBe(600);
    expect(
      await db.select().from(screenChecks).where(eq(screenChecks.userId, fixture.id)),
    ).toHaveLength(1);
  });
  it('keeps checking for recovery in AUTO_PAUSED focus, but never during a manual pause', async () => {
    ready();
    await db
      .update(focusSessions)
      .set({ runState: 'AUTO_PAUSED', intendedActivity: 'Mathematics' })
      .where(eq(focusSessions.id, fixture.sessionId));
    expect((await upload().expect(201)).body.relevance).toBe('RELEVANT');
    clock.advance(5_000);
    await db
      .update(focusSessions)
      .set({ runState: 'PAUSED', pauseReason: 'USER' })
      .where(eq(focusSessions.id, fixture.sessionId));
    expect((await upload().expect(409)).body.error.code).toBe('SESSION_NOT_IN_FOCUS');
  });
  it('denies direct SCREEN start and restarting transitions without trusted binding; timer-only controls still start', async () => {
    const route = '/api/v1/focus-sessions',
      query = { connectionId: fixture.host };
    await db
      .update(focusSessions)
      .set({ runState: 'PAUSED', pauseReason: 'EXTENSION_DISCONNECTED' })
      .where(eq(focusSessions.id, fixture.sessionId));
    const resume = await http
      .post(route + '/' + fixture.sessionId + '/resume')
      .query(query)
      .set(auth())
      .expect(409);
    expect(resume.body.error.code).toBe('SCREEN_EXTENSION_NOT_READY');
    const [prior] = await db
      .update(focusSessions)
      .set({ status: 'ABORTED', endedAt: now, endReason: 'USER_STOPPED' })
      .where(eq(focusSessions.id, fixture.sessionId))
      .returning();
    const input = {
      ...query,
      name: 'Start',
      category: 'STUDY',
      intendedActivity: 'Math',
      taskIds: [],
      timerConfig: prior!.timerConfig,
      monitoringConfig: prior!.monitoringConfig,
    };
    expect((await http.post(route).set(auth()).send(input).expect(409)).body.error.code).toBe(
      'SCREEN_EXTENSION_NOT_READY',
    );
    await http
      .post(route)
      .set(auth())
      .send({
        ...input,
        monitoringConfig: {
          ...input.monitoringConfig,
          components: [],
          browserOnlyConsentVersion: undefined,
        },
      })
      .expect(201);
  });
  it('rechecks SCREEN consent after setup preflight and rolls back a start revoked during writes', async () => {
    const [prior] = await db
      .update(focusSessions)
      .set({ status: 'ABORTED', endedAt: now, endReason: 'USER_STOPPED' })
      .where(eq(focusSessions.id, fixture.sessionId))
      .returning();
    const repo = app.get(FocusSessionsRepository),
      c = new AbortController();
    vi.spyOn(app.get(ScreenBinding), 'requireBrowserOnly').mockResolvedValue({
      signal: c.signal,
      eligibleSince: now,
      recheck: async () => true,
      pinSession: async () => undefined,
    } as never);
    const start = () =>
      http.post('/api/v1/focus-sessions').set(auth()).send({
        connectionId: fixture.host,
        name: 'race',
        category: 'STUDY',
        intendedActivity: 'Math',
        taskIds: [],
        timerConfig: prior!.timerConfig,
        monitoringConfig: prior!.monitoringConfig,
      });
    vi.spyOn(repo, 'availableTasks').mockImplementationOnce(async () => {
      await db
        .update(userPreferences)
        .set({ screenConsentAt: null })
        .where(eq(userPreferences.userId, fixture.id));
      return [];
    });
    await start().expect(422);
    await db
      .update(userPreferences)
      .set({ screenConsentAt: now })
      .where(eq(userPreferences.userId, fixture.id));
    const insertEvent = repo.insertEvent.bind(repo);
    vi.spyOn(repo, 'insertEvent').mockImplementation(async (...args) => {
      await insertEvent(...args);
      if (args[2] === 'PHASE_STARTED') c.abort();
    });
    expect((await start().expect(409)).body.error.code).toBe('SCREEN_EXTENSION_NOT_READY');
    expect(await repo.findActive(fixture.id)).toBeUndefined();
  });
  it.each(['resume', 'auto-resume', 'skip-break', 'advance'] as const)(
    'rolls back %s if the trusted SCREEN lease expires during event writes',
    async (action) => {
      const repo = app.get(FocusSessionsRepository),
        c = ready();
      vi.spyOn(app.get(ScreenBinding), 'requireBrowserOnly').mockResolvedValue({
        signal: c.signal,
        eligibleSince: now,
        recheck: async () => true,
        pinSession: async () => undefined,
      });
      const at = eq(focusSessions.id, fixture.sessionId);
      const [s] = await db.select().from(focusSessions).where(at);
      const [before] = await db
        .update(focusSessions)
        .set({
          runState:
            action === 'resume' ? 'PAUSED' : action === 'auto-resume' ? 'AUTO_PAUSED' : 'RUNNING',
          pauseReason: action === 'resume' ? 'EXTENSION_DISCONNECTED' : null,
          currentPhase: action === 'skip-break' ? 'SHORT_BREAK' : 'FOCUS',
          phaseElapsedSeconds: 1500,
          timerConfig: { ...s!.timerConfig, plannedCycles: 4, autoStartBreaks: true },
        })
        .where(at)
        .returning();
      const add = repo.insertEvent.bind(repo);
      vi.spyOn(repo, 'insertEvent').mockImplementation(async (...args) => {
        await add(...args);
        c.abort();
      });
      const route = '/api/v1/focus-sessions/' + fixture.sessionId + '/' + action,
        connectionId = fixture.host;
      const req = http.post(route).set(auth());
      if (action === 'resume' || action === 'skip-break') req.query({ connectionId });
      else if (action === 'advance')
        req.send({ connectionId, expectedPhase: 'FOCUS', expectedCycle: 1 });
      else req.send({ connectionId });
      expect((await req.expect(409)).body.error.code).toBe('SCREEN_EXTENSION_NOT_READY');
      expect(c.signal.aborted).toBe(true);
      const [after] = await db.select().from(focusSessions).where(at);
      expect(after).toEqual(before);
      expect(await repo.events(fixture.sessionId)).toHaveLength(0);
    },
  );
  it('AC-SCR-06: break, missing readiness, wrong host, withdrawn consent and another owner never classify', async () => {
    const classify = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'classifyScreen');
    expect((await upload().expect(409)).body.error.code).toBe('SCREEN_EXTENSION_NOT_READY');
    ready();
    const other = await makeFixture();
    await upload(syntheticJpeg, 'image/jpeg', other.sessionId).expect(404);
    await http
      .get('/api/v1/focus-sessions/' + other.sessionId + '/screen-checks')
      .set(auth())
      .expect(404);
    await upload(syntheticJpeg, 'image/jpeg', fixture.sessionId, randomUUID()).expect(403);
    await db
      .update(focusSessions)
      .set({ currentPhase: 'SHORT_BREAK' })
      .where(eq(focusSessions.id, fixture.sessionId));
    expect((await upload().expect(409)).body.error.code).toBe('SESSION_NOT_IN_FOCUS');
    await db
      .update(userPreferences)
      .set({ screenConsentAt: null })
      .where(eq(userPreferences.userId, fixture.id));
    expect((await upload().expect(422)).body.error.code).toBe('MONITORING_CONSENT_REQUIRED');
    expect(classify).not.toHaveBeenCalled();
  });
  it('AC-SCR-09: the actual dispatched prompt contains both selected titles and marks the current task', async () => {
    ready();
    const taskA = randomUUID(),
      taskB = randomUUID();
    const { tasks } = await import('@fokuslah/db');
    for (const [id, title] of [
      [taskA, 'Algebra'],
      [taskB, 'Geometry'],
    ] as const) {
      await db
        .insert(tasks)
        .values({ id, userId: fixture.id, title, notes: 'PRIVATE-NOTES', sortOrder: 0 });
      await db.insert(focusSessionTasks).values({
        sessionId: fixture.sessionId,
        taskId: id,
        taskTitleSnapshot: title,
        addedAt: now,
      });
    }
    await db
      .update(focusSessions)
      .set({ currentTaskId: taskB })
      .where(eq(focusSessions.id, fixture.sessionId));
    const provider = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'classifyScreen');
    await upload().expect(201);
    const ctx = provider.mock.calls[0]![0].context;
    expect(ctx.tasks).toEqual(
      expect.arrayContaining([
        { title: 'Algebra', current: false },
        { title: 'Geometry', current: true },
      ]),
    );
    const prompt = buildScreenPrompt(ctx).text;
    for (const field of ['PRIVATE-NOTES', fixture.id, taskA, taskB, 'private session'])
      expect(prompt).not.toContain(field);
  });
  it('AC-SCR-14: a target changed from another device invalidates opaque screen evidence without disclosing it', async () => {
    ready();
    const header = 'x-screen-evidence-revision';
    const first = (await upload().expect(201)).headers[header];
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    clock.advance(5_000);
    expect((await upload().expect(201)).headers[header]).toBe(first);
    const secondDevice = tokens.signAccessToken({
      id: fixture.id,
      authSessionId: randomUUID(),
      role: 'USER',
      status: 'ACTIVE',
      clientType: 'ANDROID',
    }).accessToken;
    const target = 'new-private-target.com';
    const created = await http
      .post('/api/v1/distraction-targets')
      .set({ Authorization: 'Bearer ' + secondDevice, 'x-client-type': 'ANDROID' })
      .send({ type: 'DOMAIN', value: target, category: 'ENTERTAINMENT' })
      .expect(201);
    clock.advance(5_000);
    const response = await upload().expect(201);
    const changed = response.headers[header];
    expect(changed).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(changed).not.toBe(first);
    const history = await http.get(path()).set(auth()).expect(200);
    expect(history.headers[header]).toBeUndefined();
    expect((await upload().expect(409)).headers[header]).toBeUndefined();
    for (const secret of [changed, first, target, created.body.id]) {
      expect(JSON.stringify(response.body)).not.toContain(secret);
      expect(JSON.stringify(history.body)).not.toContain(secret);
      expect(lines.join('')).not.toContain(secret);
    }
  });
  it('rejects concurrent replay and drops a late revoked observation without quota or history', async () => {
    const c = ready();
    const p = app.get<AiProvider>(AI_PROVIDER),
      original = p.classifyScreen.bind(p);
    vi.spyOn(p, 'classifyScreen').mockImplementationOnce(async (input) => {
      const r = await original(input);
      c.abort();
      return r;
    });
    await upload().expect(502);
    expect((await http.get(path()).set(auth()).expect(200)).body).toEqual([]);
    vi.restoreAllMocks();
    ready();
    const results = await Promise.all([upload(), upload()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      (await http.get('/api/v1/screen-monitoring/status').set(auth()).expect(200)).body.usedToday,
    ).toBe(1);
  });
});
