import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { io, type Socket } from 'socket.io-client';
import { PAIRING_CODE_TTL_SECONDS } from '@fokuslah/shared';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import { EnforcementAckService } from '../src/modules/enforcement/enforcement-ack.service';
import { MailpitClient } from './fixtures/mailpit';

/** M8-03 Android enforcement + lockdown pairing codes e2e (AC-DEV-01, 02, 03, 05, 07; AC-ENF-10). */
describe('M8-03 Android enforcement and lockdown codes', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clock: FakeClock;
  let origin: string;
  let ackService: EnforcementAckService;
  let clientIp = '198.20.0.1';
  let ipCounter = 0;
  const sockets: Socket[] = [];
  const web = { 'x-client-type': 'WEB' };
  const android = { 'x-client-type': 'ANDROID' };
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const password = 'focus1234';
  const prevFeatureEnforcement = process.env.FEATURE_ENFORCEMENT;

  const newIp = () => (clientIp = `198.20.0.${(ipCounter = (ipCounter % 200) + 1)}`);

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

  const activeUserWithAndroid = async () => {
    const email = `m8-03-${randomUUID()}@example.test`;
    newIp();
    await http
      .post('/api/v1/auth/register')
      .set(web)
      .send({
        email,
        displayName: 'M8-03 User',
        password,
        acceptTerms: true,
        termsVersion: '2026-11-01',
        timezone: 'Asia/Kuala_Lumpur',
      })
      .expect(201);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token: await tokenFromMail(email) })
      .expect(200);
    const webToken = verified.body.accessToken as string;

    newIp();
    const androidLogin = await http
      .post('/api/v1/auth/login')
      .set(android)
      .send({ email, password })
      .expect(200);
    const androidToken = androidLogin.body.accessToken as string;

    const registered = await http
      .post('/api/v1/devices')
      .set({ ...android, ...auth(androidToken) })
      .send({
        type: 'ANDROID',
        platform: 'ANDROID',
        installationId: randomUUID(),
        name: 'Test Pixel',
        appVersion: '0.1.0',
        osVersion: 'Android 15',
      })
      .expect(201);

    return {
      id: verified.body.user.id as string,
      email,
      webToken,
      androidToken,
      deviceId: registered.body.id as string,
    };
  };

  const startFocusSession = async (webToken: string): Promise<string> => {
    const res = await http
      .post('/api/v1/focus-sessions')
      .set({ ...web, ...auth(webToken) })
      .send({
        name: 'M8-03 Study',
        category: 'STUDY',
        timerConfig: {
          preset: 'CLASSIC',
          focusMinutes: 25,
          shortBreakMinutes: 5,
          longBreakMinutes: 15,
          cyclesBeforeLongBreak: 4,
          plannedCycles: 1,
          autoStartBreaks: true,
          autoStartFocus: true,
        },
        monitoringConfig: {
          components: [],
          handSource: 'WEBCAM',
          violationGraceSeconds: 10,
          autoPauseOnViolation: true,
          handIdleThresholdSeconds: 120,
          screenHeartbeatSeconds: 60,
          alertTypes: [],
        },
        connectionId: 'host-1',
      })
      .expect(201);
    return res.body.id as string;
  };

  const connectSocket = (token: string, clientType = 'WEB'): Promise<Socket> =>
    new Promise((resolve, reject) => {
      const s = io(origin, {
        path: '/socket.io',
        transports: ['websocket'],
        auth: { token, clientType },
      });
      sockets.push(s);
      s.once('connect', () => resolve(s));
      s.once('connect_error', reject);
    });

  beforeAll(async () => {
    process.env.FEATURE_ENFORCEMENT = 'true';
    mailpit = new MailpitClient(process.env.MAILPIT_API_URL ?? 'http://localhost:8025');
    clock = new FakeClock(new Date('2026-12-03T08:00:00Z'));
    const mod = await NestTest.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = mod.createNestApplication<NestExpressApplication>();
    app.use((req: Request, _res: Response, next: NextFunction) => {
      Object.defineProperty(req, 'ip', { configurable: true, get: () => clientIp });
      next();
    });
    configureHttp(app);
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address() as AddressInfo;
    origin = `http://127.0.0.1:${addr.port}`;
    http = request(origin);
    ackService = app.get(EnforcementAckService);
  }, 60_000);

  afterEach(() => {
    while (sockets.length > 0) sockets.pop()?.disconnect();
  });

  afterAll(async () => {
    if (prevFeatureEnforcement === undefined) delete process.env.FEATURE_ENFORCEMENT;
    else process.env.FEATURE_ENFORCEMENT = prevFeatureEnforcement;
    await app?.close();
  });

  it('AC-DEV-01, AC-DEV-02, AC-DEV-03, AC-DEV-05: lockdown code expiry, concurrency, account mismatch, and 6th-code eviction', async () => {
    const userA = await activeUserWithAndroid();
    const userB = await activeUserWithAndroid();
    const sessionId = await startFocusSession(userA.webToken);

    // AC-DEV-05: Creating 6 codes invalidates the 1st (oldest unconsumed).
    const codes: string[] = [];
    for (let i = 0; i < 6; i++) {
      clock.advance(1000);
      const res = await http
        .post('/api/v1/pairing-codes')
        .set({ ...web, ...auth(userA.webToken) })
        .send({ purpose: 'ANDROID_LOCKDOWN', focusSessionId: sessionId })
        .expect(201);
      codes.push(res.body.code as string);
      expect(res.body.url).toBe(`fokuslah://lockdown?code=${res.body.code}`);
    }
    newIp();
    await http
      .post('/api/v1/pairing-codes/claim')
      .set({ ...android, ...auth(userA.androidToken) })
      .send({ code: codes[0] })
      .expect(410);

    // AC-DEV-03: User B claiming user A's code gets 403 PAIRING_ACCOUNT_MISMATCH.
    newIp();
    const mismatch = await http
      .post('/api/v1/pairing-codes/claim')
      .set({ ...android, ...auth(userB.androidToken) })
      .send({ code: codes[1] })
      .expect(403);
    expect(mismatch.body.error.code).toBe('PAIRING_ACCOUNT_MISMATCH');

    // AC-DEV-02: Two concurrent claims of one code → exactly one 200, one 410.
    newIp();
    const [r1, r2] = await Promise.all([
      http
        .post('/api/v1/pairing-codes/claim')
        .set({ ...android, ...auth(userA.androidToken) })
        .send({ code: codes[1] }),
      http
        .post('/api/v1/pairing-codes/claim')
        .set({ ...android, ...auth(userA.androidToken) })
        .send({ code: codes[1] }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 410]);

    // AC-DEV-01: Claiming after 121 s returns 410 PAIRING_CODE_INVALID.
    clock.advance((PAIRING_CODE_TTL_SECONDS + 1) * 1000);
    newIp();
    const expired = await http
      .post('/api/v1/pairing-codes/claim')
      .set({ ...android, ...auth(userA.androidToken) })
      .send({ code: codes[5] })
      .expect(410);
    expect(expired.body.error.code).toBe('PAIRING_CODE_INVALID');
  });

  it('AC-DEV-07: 11 claim attempts in one minute from one IP returns 429 on the 11th', async () => {
    const user = await activeUserWithAndroid();
    newIp();
    for (let i = 0; i < 10; i++) {
      const res = await http
        .post('/api/v1/pairing-codes/claim')
        .set({ ...android, ...auth(user.androidToken) })
        .send({ code: 'ABCD1234' });
      expect(res.status).toBe(410);
    }
    const eleventh = await http
      .post('/api/v1/pairing-codes/claim')
      .set({ ...android, ...auth(user.androidToken) })
      .send({ code: 'ABCD1234' })
      .expect(429);
    expect(eleventh.body.error.code).toBe('RATE_LIMITED');
  });

  it('Android app rules, enforcement state, intercepts, ack, and AC-ENF-10 LOCKDOWN_FAILED', async () => {
    const user = await activeUserWithAndroid();
    const webSocket = await connectSocket(user.webToken);

    await http
      .patch('/api/v1/enforcement/settings')
      .set({ ...web, ...auth(user.webToken) })
      .send({
        focusModeEnabled: true,
        androidFocusEnabled: true,
        suppressNotifications: true,
        notificationSuppressionMode: 'BLOCKED_APPS',
      })
      .expect(200);

    const rulesRes = await http
      .put('/api/v1/android-app-rules')
      .set({ ...android, ...auth(user.androidToken) })
      .send({
        rules: [
          {
            packageName: 'com.instagram.android',
            label: 'Instagram',
            blockDuringFocus: true,
            blockBeforeDailyGoal: true,
          },
        ],
      })
      .expect(200);
    expect(rulesRes.body).toHaveLength(1);
    expect(rulesRes.body[0].packageName).toBe('com.instagram.android');

    const sessionId = await startFocusSession(user.webToken);
    const stateRes = await http
      .get('/api/v1/enforcement/state')
      .set({ ...android, ...auth(user.androidToken) })
      .expect(200);
    expect(stateRes.body.android.active).toBe(true);
    expect(stateRes.body.android.suppressNotifications).toBe(true);
    expect(stateRes.body.android.notificationSuppressionMode).toBe('BLOCKED_APPS');
    expect(stateRes.body.android.blockedPackages).toContain('com.instagram.android');

    // AC-ENF-10: Trigger 10 s ack timeout before device acks → host warning + LOCKDOWN_FAILED notification.
    const hostStatusPromise = new Promise<{ deviceId: string; applied: boolean; version: number }>(
      (resolve) => webSocket.once('enforcement:device-status', resolve),
    );
    await ackService.handleAckTimeout(user.id, sessionId, stateRes.body.version as number);
    const hostStatus = await hostStatusPromise;
    expect(hostStatus).toMatchObject({
      deviceId: user.deviceId,
      applied: false,
      version: stateRes.body.version,
    });

    const notifRes = await http
      .get('/api/v1/notifications')
      .set({ ...web, ...auth(user.webToken) })
      .expect(200);
    expect(
      (notifRes.body.items as { type: string }[]).some((n) => n.type === 'LOCKDOWN_FAILED'),
    ).toBe(true);

    // Android ack via REST updates host status to applied=true.
    const ackedPromise = new Promise<{ deviceId: string; applied: boolean; version: number }>(
      (resolve) => webSocket.once('enforcement:device-status', resolve),
    );
    await http
      .post('/api/v1/enforcement/ack')
      .set({ ...android, ...auth(user.androidToken) })
      .send({ deviceId: user.deviceId, version: stateRes.body.version, applied: true })
      .expect(204);
    expect(await ackedPromise).toMatchObject({
      deviceId: user.deviceId,
      applied: true,
      version: stateRes.body.version,
    });

    // Android intercept batching + 60 s dedupe.
    const interceptRes = await http
      .post('/api/v1/enforcement/intercepts')
      .set({ ...android, ...auth(user.androidToken) })
      .send({
        events: [
          {
            id: randomUUID(),
            occurredAt: clock.now().toISOString(),
            platform: 'ANDROID',
            target: 'com.instagram.android',
          },
          {
            id: randomUUID(),
            occurredAt: new Date(clock.now().getTime() + 10_000).toISOString(),
            platform: 'ANDROID',
            target: 'com.instagram.android',
          },
        ],
      })
      .expect(201);
    expect(interceptRes.body.accepted).toBe(1);

    // Cross-platform intercept from Android must be rejected (403/404).
    const crossPlatform = await http
      .post('/api/v1/enforcement/intercepts')
      .set({ ...android, ...auth(user.androidToken) })
      .send({
        events: [
          {
            id: randomUUID(),
            occurredAt: clock.now().toISOString(),
            platform: 'WEB',
            target: 'youtube.com',
          },
        ],
      });
    expect([403, 404]).toContain(crossPlatform.status);

    // Unknown presetId in PUT /android-app-rules returns 404 PRESET_NOT_FOUND instead of 500.
    const badPreset = await http
      .put('/api/v1/android-app-rules')
      .set({ ...android, ...auth(user.androidToken) })
      .send({
        rules: [
          {
            packageName: 'com.instagram.android',
            label: 'Instagram',
            blockDuringFocus: true,
            blockBeforeDailyGoal: false,
            presetId: randomUUID(),
          },
        ],
      })
      .expect(404);
    expect(badPreset.body.error.code).toBe('PRESET_NOT_FOUND');

    // BR-GOAL-06: Deleting the DAILY goal disables androidDailyEnabled too.
    await http
      .put('/api/v1/users/me/goals')
      .set({ ...web, ...auth(user.webToken) })
      .send({ daily: 60, weekly: null, monthly: null })
      .expect(200);
    await http
      .patch('/api/v1/enforcement/settings')
      .set({ ...web, ...auth(user.webToken) })
      .send({ androidDailyEnabled: true })
      .expect(200);
    await http
      .put('/api/v1/users/me/goals')
      .set({ ...web, ...auth(user.webToken) })
      .send({ daily: null, weekly: null, monthly: null })
      .expect(200);
    const afterGoalDelete = await http
      .get('/api/v1/enforcement/settings')
      .set({ ...web, ...auth(user.webToken) })
      .expect(200);
    expect(afterGoalDelete.body.androidDailyEnabled).toBe(false);
  });
});
