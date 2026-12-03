import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  authSessions,
  calibrationProfiles,
  focusSessions,
  userPreferences,
  users,
  type Database,
} from '@fokuslah/db';
import { BROWSER_ONLY_CONSENT_VERSION, CONSENT_VERSION } from '@fokuslah/shared';
import {
  ScreenBoundSchema,
  ScreenLiveRequestSchema,
  ScreenObserveSchema,
  ScreenStatusSchema,
} from '@fokuslah/schemas';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { API_ENV, type ApiEnv } from '../src/config/env';
import { configureHttp } from '../src/http';
import { AI_PROVIDER, type AiProvider } from '../src/infrastructure/ai/ai-provider';
import { DB } from '../src/infrastructure/database/database.module';
import { RealtimeEmitter } from '../src/infrastructure/realtime/realtime-emitter';
import { AuthTokenService } from '../src/modules/auth/auth-token.service';
import { ScreenBindingStore } from '../src/modules/screen-monitoring/screen-binding-store';
import { ScreenLossRecovery } from '../src/modules/screen-monitoring/screen-loss-recovery';
import { FocusSessionsRepository } from '../src/modules/focus-sessions/focus-sessions.repository';
import { ScreenSessionAccessRepository } from '../src/modules/screen-monitoring/screen-session-access.repository';
import { installationRoom } from '../src/modules/screen-monitoring/screen-pairing';
import { screenFixture, syntheticJpeg } from './fixtures/screen-check';
import { openScreenSocket, waitForEvent, type TestSocket } from './fixtures/live-screen-socket';

describe('M7-04 authenticated web/extension integration', () => {
  const t0 = new Date('2026-01-01T03:00:00Z');
  const clock = new FakeClock(t0),
    sockets: TestSocket[] = [],
    owners: string[] = [];
  let app: NestExpressApplication,
    db: Database,
    http: ReturnType<typeof request>,
    tokens: AuthTokenService,
    env: ApiEnv;
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = module.createNestApplication<NestExpressApplication>({ logger: false });
    configureHttp(app);
    await app.listen(0, '127.0.0.1');
    http = request(app.getHttpServer());
    db = app.get(DB);
    tokens = app.get(AuthTokenService);
    env = app.get(API_ENV);
  });
  afterAll(async () => {
    if (env) env.FEATURE_BROWSER_ENFORCEMENT = false;
    for (const s of sockets) s.disconnect();
    vi.restoreAllMocks();
    if (db)
      for (const id of owners)
        await db.delete(users).where(and(eq(users.id, id), eq(users.email, id + '@example.test')));
    await app?.close();
  });
  async function connect(token: string) {
    const s = await openScreenSocket(await app.getUrl(), token);
    sockets.push(s);
    return s;
  }
  const makeOwner = async () => {
    const f = await screenFixture(db, tokens, t0);
    owners.push(f.id);
    const [prior] = await db
      .update(focusSessions)
      .set({ status: 'ABORTED', endedAt: t0, endReason: 'USER_STOPPED' })
      .where(eq(focusSessions.id, f.sessionId))
      .returning();
    if (!prior) throw new Error('Missing fixture row');
    return { ...f, prior };
  };
  const extension = async (owner: string) => {
    const authSessionId = randomUUID();
    await db.insert(authSessions).values({
      id: authSessionId,
      userId: owner,
      clientType: 'EXTENSION',
      refreshTokenHash: randomUUID(),
      familyId: randomUUID(),
      expiresAt: new Date(+t0 + 86400000),
      lastUsedAt: t0,
    });
    const token = tokens.signAccessToken({
      id: owner,
      authSessionId,
      role: 'USER',
      status: 'ACTIVE',
      clientType: 'EXTENSION',
    }).accessToken;
    const install = {
      installationId: randomUUID(),
      type: 'BROWSER_EXTENSION',
      platform: 'CHROME',
      name: 'Fixture',
      appVersion: '1.0',
    };
    const register = () =>
      http
        .post('/api/v1/devices')
        .set('Authorization', 'Bearer ' + token)
        .send(install);
    const id = (await register().expect(201)).body.id as string;
    const socket = await connect(token);
    readyProbe(socket);
    return { token, id, socket };
  };
  function readyProbe(socket: TestSocket) {
    socket.on('screen:ready-request', (raw, ack) => {
      if (raw && typeof raw === 'object' && 'requestId' in raw && typeof ack === 'function')
        ack({ requestId: raw.requestId, ok: true });
    });
  }
  it('default-off socket cannot create even a pending challenge', async () => {
    const f = await makeOwner(),
      web = await connect(f.token);
    expect(env.FEATURE_BROWSER_ENFORCEMENT).toBe(false);
    expect(env.FEATURE_ENFORCEMENT).toBe(false);
    await expect(
      web.timeout(300).emitWithAck('screen:pair', { challenge: randomUUID() }),
    ).rejects.toThrow();
    expect((await app.get(ScreenBindingStore).read(f.id)).pending).toEqual([]);
    const profileId = randomUUID();
    await db.insert(calibrationProfiles).values({
      id: profileId,
      userId: f.id,
      name: 'Fixture',
      algorithmVersion: 1,
      components: ['FACE'],
    });
    await db
      .update(userPreferences)
      .set({ monitoringConsentAt: t0 })
      .where(eq(userPreferences.userId, f.id));
    await http
      .post('/api/v1/focus-sessions')
      .set('Authorization', 'Bearer ' + f.token)
      .send({
        name: 'Camera only',
        category: 'STUDY',
        timerConfig: f.prior.timerConfig,
        calibrationProfileId: profileId,
        monitoringConfig: { ...f.prior.monitoringConfig, components: ['FACE'] },
        connectionId: web.id,
        taskIds: [],
      })
      .expect(201);
    expect(await app.get(ScreenSessionAccessRepository).observe(f.id, web.id)).toBeNull();
  });
  it('AC-SCR-17: fresh authenticated pairing cancels an abandoned unpinned fallback lease atomically', async () => {
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    const f = await makeOwner(),
      host = await connect(f.token),
      store = app.get(ScreenBindingStore);
    expect(
      await host
        .timeout(2500)
        .emitWithAck('screen:fallback-lease', { consentVersion: BROWSER_ONLY_CONSENT_VERSION }),
    ).toEqual({ leaseId: expect.any(String) });
    await vi.waitFor(async () => {
      expect(await host.timeout(2500).emitWithAck('screen:pair', { challenge: randomUUID() })).toBe(
        true,
      );
    });
    expect((await store.read(f.id)).browserOnly).toEqual([]);
  });
  it('AC-SCR-17/19: browser-only start needs its own authenticated host, version and live share; even a direct upload cannot call the provider', async () => {
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    const f = await makeOwner();
    const host = await connect(f.token),
      observer = await connect(f.token);
    let live = false;
    host.on('screen:track-request', (raw, ack) => {
      if (typeof ack === 'function' && raw && typeof raw === 'object' && 'requestId' in raw)
        ack(live ? { requestId: raw.requestId, ok: true } : null);
    });
    const start = (connectionId: string, consentVersion?: string) =>
      http
        .post('/api/v1/focus-sessions')
        .set('Authorization', 'Bearer ' + f.token)
        .send({
          name: 'Fallback test',
          category: 'STUDY',
          intendedActivity: 'Math',
          timerConfig: f.prior.timerConfig,
          monitoringConfig: {
            ...f.prior.monitoringConfig,
            browserOnlyConsentVersion: consentVersion,
          },
          taskIds: [],
          connectionId,
        });
    await start(host.id, BROWSER_ONLY_CONSENT_VERSION).expect(409);
    expect(
      await host.timeout(2500).emitWithAck('screen:fallback-lease', { consentVersion: 'obsolete' }),
    ).toBeNull();
    const issued = await host
      .timeout(2500)
      .emitWithAck('screen:fallback-lease', { consentVersion: BROWSER_ONLY_CONSENT_VERSION });
    expect(issued).toEqual({ leaseId: expect.any(String) });
    await start(observer.id, BROWSER_ONLY_CONSENT_VERSION).expect(409);
    await start(host.id, BROWSER_ONLY_CONSENT_VERSION).expect(409);
    live = true;
    await start(host.id).expect(409);
    const r = await start(host.id, BROWSER_ONLY_CONSENT_VERSION).expect(201);
    expect(r.body.monitoringConfig.browserOnlyConsentVersion).toBe(BROWSER_ONLY_CONSENT_VERSION);
    const classify = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'classifyScreen');
    try {
      await http
        .post('/api/v1/screen-checks')
        .set('Authorization', 'Bearer ' + f.token)
        .query({ connectionId: host.id })
        .field('sessionId', r.body.id)
        .field('capturedAt', clock.now().toISOString())
        .attach('image', syntheticJpeg, { filename: 'synthetic.jpg', contentType: 'image/jpeg' })
        .expect(403);
      expect(classify).not.toHaveBeenCalled();
    } finally {
      classify.mockRestore();
    }
    // This client never issues screen:release. An active pin is exclusive, a terminal one is not.
    const pairAgain = () =>
      host.timeout(2500).emitWithAck('screen:pair', { challenge: randomUUID() });
    expect(await pairAgain()).toBe(false);
    await http
      .post('/api/v1/focus-sessions/' + r.body.id + '/end')
      .set('Authorization', 'Bearer ' + f.token)
      .query({ connectionId: host.id })
      .send({})
      .expect(200);
    await vi.waitFor(async () => expect(await pairAgain()).toBe(true));
  });
  it('AC-SCR-08/10/11/15: pair, suppress, observe only on host, lose last socket, and explicitly resume', async () => {
    // Opt in only inside this ephemeral test Nest application. The default-off
    // control above uses the actual production defaults, not a fake registrar.
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    const f = await makeOwner(),
      foreign = await makeOwner(),
      host = await connect(f.token),
      observer = await connect(f.token),
      ext = await extension(f.id),
      stranger = await extension(foreign.id);
    let currentShare = false;
    host.on('screen:track-request', (raw, ack) => {
      if (raw && typeof raw === 'object' && 'requestId' in raw && typeof ack === 'function')
        ack(currentShare ? { requestId: raw.requestId, ok: true } : null);
    });
    const store = app.get(ScreenBindingStore);
    const offer = async (web: TestSocket) => {
      const challenge = randomUUID();
      expect(await web.timeout(2500).emitWithAck('screen:pair', { challenge })).toBe(true);
      return challenge;
    };
    const claim = async (sender: TestSocket, challenge: string) => {
      const result = waitForEvent(
        sender,
        'screen:bound',
        (v) => ScreenBoundSchema.safeParse(v).data?.challenge === challenge,
      );
      sender.emit('extension:pair', { deviceId: ext.id, challenge });
      return ScreenBoundSchema.parse(await result).bindingId;
    };
    const status = async (
      extensionSocket: TestSocket,
      id: string,
      privacy: 'ELIGIBLE' | 'EXCLUDED',
      generation: number,
      readiness: 'READY' | 'PERMISSION' | 'ERROR' = 'READY',
    ) => {
      const seen = waitForEvent(
        host,
        'screen:status',
        (v) => ScreenStatusSchema.safeParse(v).data?.generation === generation,
      );
      extensionSocket.emit('extension:privacy', {
        bindingId: id,
        privacy,
        readiness,
        generation,
      });
      await seen;
    };
    const share = async (id: string) => {
      currentShare = true;
      host.emit('screen:share', { bindingId: id, live: true });
      await vi.waitFor(async () =>
        expect((await store.read(f.id)).bindings.find((b) => b.id === id)?.live).toBe(true),
      );
    };
    const start = () =>
      http
        .post('/api/v1/focus-sessions')
        .set('Authorization', 'Bearer ' + f.token)
        .send({
          name: 'Socket study',
          category: 'STUDY',
          intendedActivity: 'Math',
          timerConfig: f.prior.timerConfig,
          monitoringConfig: f.prior.monitoringConfig,
          connectionId: host.id,
          taskIds: [],
        });
    expect((await start().expect(409)).body.error.code).toBe('SCREEN_EXTENSION_NOT_READY');
    const challenge = await offer(host);
    stranger.socket.emit('extension:pair', { challenge, deviceId: stranger.id });
    const binding = await claim(ext.socket, challenge);
    expect((await store.read(foreign.id)).bindings).toHaveLength(0);
    ext.socket.emit('extension:pair', { challenge, deviceId: ext.id });
    await status(ext.socket, binding, 'ELIGIBLE', 1);
    const busyChallenge = await offer(observer);
    const busy = waitForEvent(
      observer,
      'screen:status',
      (v) => ScreenStatusSchema.safeParse(v).data?.readiness === 'BUSY',
    );
    ext.socket.emit('extension:pair', { challenge: busyChallenge, deviceId: ext.id });
    await busy;
    expect((await store.read(f.id)).bindings.map((b) => b.id)).toEqual([binding]);
    expect((await start().expect(409)).body.error.code).toBe('SCREEN_EXTENSION_NOT_READY');
    await share(binding);
    await status(ext.socket, binding, 'ELIGIBLE', 2, 'PERMISSION');
    expect((await start().expect(409)).body.error.code).toBe('SCREEN_EXTENSION_NOT_READY');
    await status(ext.socket, binding, 'ELIGIBLE', 3, 'ERROR');
    expect((await start().expect(409)).body.error.code).toBe('SCREEN_EXTENSION_NOT_READY');
    await status(ext.socket, binding, 'ELIGIBLE', 4);
    const sessionId = (await start().expect(201)).body.id as string;
    const observe = waitForEvent(
      ext.socket,
      'screen:observe',
      (v) => ScreenObserveSchema.safeParse(v).data?.sessionId === sessionId,
    );
    host.emit('screen:refresh', { bindingId: binding });
    await observe;
    const foreignTab = vi.fn(),
      observerTab = vi.fn();
    stranger.socket.on('extension:active-tab', foreignTab);
    observer.on('extension:active-tab', observerTab);
    const event = { sessionId, domain: 'youtube.com', at: clock.now().toISOString() };
    const seen = waitForEvent(host, 'extension:active-tab');
    ext.socket.emit('extension:active-tab', event);
    expect(await seen).toEqual(event);
    expect(observerTab).not.toHaveBeenCalled();
    expect(foreignTab).not.toHaveBeenCalled();
    const proof = 'a'.repeat(64),
      context = { domain: 'github.com', routeTemplate: '/explore', pageType: 'discovery' };
    const reply = (sock: TestSocket, name: string, data: object) =>
      sock.on(name, (raw, ack) => {
        const r = ScreenLiveRequestSchema.parse(raw);
        if (typeof ack === 'function') ack({ requestId: r.requestId, ...data });
      });
    reply(ext.socket, 'screen:privacy-request', { ok: true });
    reply(host, 'screen:surface-request', { proof });
    reply(ext.socket, 'screen:context-request', { proof, context });
    const upload = () =>
      http
        .post('/api/v1/screen-checks')
        .set('Authorization', 'Bearer ' + f.token)
        .query({ connectionId: host.id })
        .field('sessionId', sessionId)
        .field('capturedAt', clock.now().toISOString())
        .attach('image', syntheticJpeg, { filename: 'synthetic.jpg', contentType: 'image/jpeg' });
    const classify = vi.spyOn(app.get<AiProvider>(AI_PROVIDER), 'classifyScreen');
    await upload().expect(201);
    expect(classify.mock.calls.at(-1)?.[0].context.reviewedTabContext).toBeUndefined();
    clock.advance(6000);
    await db
      .update(userPreferences)
      .set({
        browserEnrichmentConsentAt: clock.now(),
        browserEnrichmentConsentVersion: CONSENT_VERSION,
      })
      .where(eq(userPreferences.userId, f.id));
    await upload().expect(201);
    expect(classify.mock.calls.at(-1)?.[0].context.reviewedTabContext).toEqual(context);
    await status(ext.socket, binding, 'EXCLUDED', 5);
    clock.advance(6000);
    await upload().expect(403);
    expect(classify).toHaveBeenCalledTimes(2);
    const unexpected = vi.fn();
    host.on('extension:active-tab', unexpected);
    ext.socket.emit('extension:active-tab', event);
    const standby = await connect(ext.token);
    standby.emit('extension:presence', { deviceId: ext.id });
    await vi.waitFor(async () =>
      expect(
        await app.get(RealtimeEmitter).hasScreenSocket(installationRoom(f.id, ext.id), standby.id),
      ).toBe(true),
    );
    ext.socket.disconnect();
    await vi.waitFor(async () =>
      expect((await store.read(f.id)).bindings.find((b) => b.id === binding)?.source).toBe(''),
    );
    const state = async () =>
      (await db.select().from(focusSessions).where(eq(focusSessions.id, sessionId)))[0];
    expect((await state())?.runState).toBe('RUNNING');
    // Force only the DB write to fail, not the real loss detector/transport.
    // The retry must use the original instant even when another worker recovers it later.
    const originalLoss = clock.now();
    const fail = vi
      .spyOn(app.get(FocusSessionsRepository), 'closeOpenViolations')
      .mockRejectedValueOnce(new Error('simulated write unavailable'));
    standby.disconnect();
    const recover = app.get(ScreenLossRecovery);
    await vi.waitFor(async () => {
      expect(fail).toHaveBeenCalled();
      expect(await recover.pending(f.id)).toBe(true);
    });
    fail.mockRestore();
    clock.advance(18000);
    await recover.applyPending();
    await vi.waitFor(
      async () => expect((await state())?.pauseReason).toBe('EXTENSION_DISCONNECTED'),
      { timeout: 4000 },
    );
    expect((await state())?.runStateChangedAt).toEqual(originalLoss);
    expect(await recover.pending(f.id)).toBe(false);
    const elapsed = (await state())?.phaseElapsedSeconds;
    clock.advance(60000);
    const reconnected = await connect(ext.token);
    readyProbe(reconnected);
    const fresh = await claim(reconnected, await offer(host));
    await status(reconnected, fresh, 'ELIGIBLE', 1);
    await share(fresh);
    expect((await state())?.runState).toBe('PAUSED');
    await http
      .post('/api/v1/focus-sessions/' + sessionId + '/resume')
      .query({ connectionId: host.id })
      .set('Authorization', 'Bearer ' + f.token)
      .expect(200);
    expect(await state()).toMatchObject({ runState: 'RUNNING', phaseElapsedSeconds: elapsed });
    expect(unexpected).not.toHaveBeenCalled();
    expect(env.FEATURE_ENFORCEMENT).toBe(false);
  }, 30000);
});
