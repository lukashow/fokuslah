import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { io, type Socket } from 'socket.io-client';
import {
  COMPANION_BIND_WINDOW_MINUTES,
  COMPANION_MAX_HOURS,
  COMPANION_OFFER_TTL_SECONDS,
} from '@fokuslah/shared';
import { createDb, devices } from '@fokuslah/db';
import { eq } from 'drizzle-orm';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { configureHttp } from '../src/http';
import { CompanionService } from '../src/modules/devices/companion.service';
import { MailpitClient } from './fixtures/mailpit';

/** M3-04 companion protocol: Companion Offers, binding and relay with scripted sockets. */
describe('M3-04 companion protocol', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clock: FakeClock;
  let origin: string;
  let companions: CompanionService;
  let clientIp = '198.19.0.1';
  let ipCounter = 0;
  const sockets: Socket[] = [];
  const connection = createDb(process.env.DATABASE_URL as string);
  const web = { 'x-client-type': 'WEB' };
  const android = { 'x-client-type': 'ANDROID' };
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const password = 'focus1234';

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

  const newIp = () => (clientIp = `198.19.0.${(ipCounter = (ipCounter % 200) + 1)}`);

  /** A verified user with a web session. */
  const activeUser = async () => {
    const email = `m3-04-${randomUUID()}@example.test`;
    newIp();
    await http
      .post('/api/v1/auth/register')
      .set(web)
      .send({
        email,
        displayName: 'M3-04 User',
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
    return {
      id: verified.body.user.id as string,
      email,
      token: verified.body.accessToken as string,
    };
  };

  /** An Android sign-in plus its registered device (registration itself is M8-02: fixture row). */
  const androidDevice = async (user: { id: string; email: string }) => {
    newIp();
    const login = await http
      .post('/api/v1/auth/login')
      .set(android)
      .send({ email: user.email, password })
      .expect(200);
    const token = login.body.accessToken as string;
    const [device] = await connection.db
      .insert(devices)
      .values({
        userId: user.id,
        type: 'ANDROID',
        platform: 'ANDROID',
        installationId: randomUUID(),
        name: 'Test phone',
        appVersion: '1.0.0',
        lastSeenAt: clock.now(),
        authSessionId: (await me(token)).authSessionId,
        capabilities: [],
      })
      .returning({ id: devices.id });
    return { token, deviceId: device!.id };
  };

  /** The auth session id is the token's `jti` claim. */
  const me = async (token: string) => {
    const payload = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as {
      jti: string;
    };
    return { authSessionId: payload.jti };
  };

  const connect = async (token: string, clientType: string) => {
    const socket = io(origin, {
      path: '/socket.io',
      transports: ['websocket'],
      auth: { token, clientType },
      reconnection: false,
      forceNew: true,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', (error) => reject(error));
    });
    return socket;
  };

  const connectError = (token: string, clientType: string) =>
    new Promise<{ code?: string }>((resolve, reject) => {
      const socket = io(origin, {
        path: '/socket.io',
        transports: ['websocket'],
        auth: { token, clientType },
        reconnection: false,
        forceNew: true,
      });
      sockets.push(socket);
      socket.once('connect', () => reject(new Error('Connected unexpectedly')));
      socket.once('connect_error', (error) =>
        resolve((error as Error & { data?: { code?: string } }).data ?? {}),
      );
    });

  /** Collects every payload of one event on a socket. */
  const record = <T>(socket: Socket, event: string) => {
    const seen: T[] = [];
    socket.on(event, (payload: T) => seen.push(payload));
    return seen;
  };

  const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

  const offer = (token: string, body: Record<string, unknown> = {}, expected = 201) =>
    http.post('/api/v1/companion-offers').set(web).set(auth(token)).send(body).expect(expected);

  const accept = (token: string, id: string, expected: number) =>
    http
      .post(`/api/v1/companion-offers/${id}/accept`)
      .set(android)
      .set(auth(token))
      .expect(expected);

  const startSession = (token: string, connectionId: string) =>
    http
      .post('/api/v1/focus-sessions')
      .set(web)
      .set(auth(token))
      .send({
        name: 'Companion study',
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
          handSource: 'PHONE_CAMERA',
          violationGraceSeconds: 10,
          autoPauseOnViolation: false,
          handIdleThresholdSeconds: 120,
          screenHeartbeatSeconds: 60,
          alertTypes: [],
        },
        connectionId,
      })
      .expect(201);

  /** Offer → accept → companion socket; optionally host a session first so it binds. */
  const boundCompanion = async () => {
    const user = await activeUser();
    const phone = await androidDevice(user);
    const host = await connect(user.token, 'WEB');
    const created = await offer(user.token);
    const claim = await accept(phone.token, created.body.id as string, 201);
    const companionToken = claim.body.accessToken as string;
    const companionId = (await me(companionToken)).authSessionId;
    const companion = await connect(companionToken, 'CAMERA_COMPANION');
    const bound = record<{ sessionId: string }>(companion, 'companion:bound');
    const session = await startSession(user.token, host.id!);
    host.emit('session:host', { sessionId: session.body.id });
    await expect.poll(() => bound.length).toBe(1);
    return {
      user,
      phone,
      host,
      companion,
      companionId,
      companionToken,
      sessionId: session.body.id as string,
    };
  };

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
    await app.listen(0, '127.0.0.1');
    origin = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    http = request(app.getHttpServer());
    mailpit = new MailpitClient(process.env.MAILPIT_URL_TEST);
    companions = app.get(CompanionService);
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    await app?.close();
    await connection.close();
  });

  it('AC-DEV-08: concurrent accepts from two phones — exactly one wins, everyone hears ACCEPTED', async () => {
    const user = await activeUser();
    const first = await androidDevice(user);
    const second = await androidDevice(user);
    const host = await connect(user.token, 'WEB');
    const phoneA = await connect(first.token, 'ANDROID');
    const phoneB = await connect(second.token, 'ANDROID');
    const offersA = record<{ offerId: string }>(phoneA, 'companion:offer');
    const offersB = record<{ offerId: string }>(phoneB, 'companion:offer');
    const offersHost = record(host, 'companion:offer');
    const closed = [host, phoneA, phoneB].map((socket) =>
      record<{ reason: string; deviceId: string | null }>(socket, 'companion:offer-closed'),
    );

    const created = await offer(user.token);
    const offerId = created.body.id as string;
    await expect.poll(() => offersA.length + offersB.length).toBe(2);
    expect(offersA[0]?.offerId).toBe(offerId);
    expect(offersHost).toHaveLength(0); // offers go to Android sockets only

    const results = await Promise.all([
      http.post(`/api/v1/companion-offers/${offerId}/accept`).set(android).set(auth(first.token)),
      http.post(`/api/v1/companion-offers/${offerId}/accept`).set(android).set(auth(second.token)),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    const loser = results.find((r) => r.status === 409)!;
    expect(loser.body.error.code).toBe('COMPANION_OFFER_CLOSED');
    const winner = results.find((r) => r.status === 201)!;
    expect(winner.body).toMatchObject({ sessionId: null });
    expect(typeof winner.body.accessToken).toBe('string');
    const winnerDevice =
      winner.request.getHeader('Authorization') === `Bearer ${first.token}`
        ? first.deviceId
        : second.deviceId;

    for (const seen of closed) {
      await expect.poll(() => seen.length).toBe(1);
      expect(seen[0]).toEqual(
        expect.objectContaining({ offerId, reason: 'ACCEPTED', deviceId: winnerDevice }),
      );
    }
  });

  it('AC-DEV-09: foreign, expired, cancelled and superseded offers', async () => {
    const owner = await activeUser();
    const stranger = await activeUser();
    const strangerPhone = await androidDevice(stranger);
    const ownerPhone = await androidDevice(owner);

    const foreign = await offer(owner.token);
    const notFound = await accept(strangerPhone.token, foreign.body.id as string, 404);
    expect(notFound.body.error.code).toBe('COMPANION_OFFER_NOT_FOUND');

    // A new offer supersedes the open one.
    const host = await connect(owner.token, 'WEB');
    const closed = record<{ offerId: string; reason: string }>(host, 'companion:offer-closed');
    const replacement = await offer(owner.token);
    await expect.poll(() => closed.length).toBe(1);
    expect(closed[0]).toMatchObject({ offerId: foreign.body.id, reason: 'SUPERSEDED' });
    expect((await accept(ownerPhone.token, foreign.body.id as string, 409)).body.error.code).toBe(
      'COMPANION_OFFER_CLOSED',
    );

    // Past the TTL the offer can no longer be accepted, and the expiry job closes it.
    clock.advance((COMPANION_OFFER_TTL_SECONDS + 1) * 1000);
    expect(
      (await accept(ownerPhone.token, replacement.body.id as string, 409)).body.error.code,
    ).toBe('COMPANION_OFFER_CLOSED');
    await companions.expireOffers();
    await expect.poll(() => closed.length).toBe(2);
    expect(closed[1]).toMatchObject({ offerId: replacement.body.id, reason: 'EXPIRED' });

    // A cancelled offer cannot be accepted either.
    const cancelled = await offer(owner.token);
    await http
      .delete(`/api/v1/companion-offers/${cancelled.body.id as string}`)
      .set(web)
      .set(auth(owner.token))
      .expect(204);
    await accept(ownerPhone.token, cancelled.body.id as string, 409);
    await http
      .delete(`/api/v1/companion-offers/${cancelled.body.id as string}`)
      .set(web)
      .set(auth(stranger.token))
      .expect(404);
  });

  it('FR-DEV-10: only a registered Android client may accept', async () => {
    const user = await activeUser();
    const created = await offer(user.token);
    const asWeb = await http
      .post(`/api/v1/companion-offers/${created.body.id as string}/accept`)
      .set(web)
      .set(auth(user.token))
      .expect(403);
    expect(asWeb.body.error.code).toBe('FORBIDDEN');
    newIp();
    const unregistered = await http
      .post('/api/v1/auth/login')
      .set(android)
      .send({ email: user.email, password })
      .expect(200);
    const missing = await accept(
      unregistered.body.accessToken as string,
      created.body.id as string,
      404,
    );
    expect(missing.body.error.code).toBe('COMPANION_OFFER_NOT_FOUND');
  });

  it('AC-DEV-04: the companion token cannot use REST and stops working when the session ends', async () => {
    const setup = await boundCompanion();
    const denied = await http.get('/api/v1/users/me').set(auth(setup.companionToken)).expect(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');

    const disconnected = new Promise<void>((resolve) =>
      setup.companion.once('disconnect', () => resolve()),
    );
    await http
      .post(`/api/v1/focus-sessions/${setup.sessionId}/end`)
      .set(web)
      .set(auth(setup.user.token))
      .send({})
      .expect(200);
    expect(await companions.revokeStale()).toBeGreaterThanOrEqual(1);
    await disconnected;
    expect((await connectError(setup.companionToken, 'CAMERA_COMPANION')).code).toBe('FORBIDDEN');
  });

  it('AC-ATT-16 (relay): state changes 0.4 s apart reach only the host, with their own times', async () => {
    const setup = await boundCompanion();
    const other = await connect(setup.user.token, 'WEB');
    const atHost = record<{ at: number; handState: string; companionId: string }>(
      setup.host,
      'companion:signal',
    );
    const atOther = record(other, 'companion:signal');
    const atPhone = record(await connect(setup.phone.token, 'ANDROID'), 'companion:signal');
    const base = Date.now();
    const signal = (at: number, handState: string) => ({
      sessionId: setup.sessionId,
      at,
      handState,
      phoneDetected: false,
      handCheck: 'PASS',
      fps: 15,
    });
    setup.companion.emit('companion:signal', signal(base, 'NO_HANDS'));
    await new Promise((resolve) => setTimeout(resolve, 400));
    setup.companion.emit('companion:signal', signal(base + 400, 'WORKING'));
    await expect.poll(() => atHost.length).toBe(2);
    expect(atHost.map((s) => [s.handState, s.at - base])).toEqual([
      ['NO_HANDS', 0],
      ['WORKING', 400],
    ]);
    expect(atHost[0]?.companionId).toBe(setup.companionId);
    await settle();
    expect(atOther).toHaveLength(0);
    expect(atPhone).toHaveLength(0);

    // A signal for another session is dropped.
    setup.companion.emit('companion:signal', {
      ...signal(base + 800, 'IDLE'),
      sessionId: randomUUID(),
    });
    await settle();
    expect(atHost).toHaveLength(2);
  });

  it('AC-ATT-17 (relay): calibration reaches the web before binding and a saved profile reaches the phone', async () => {
    const user = await activeUser();
    const phone = await androidDevice(user);
    const prepare = await connect(user.token, 'WEB');
    const claim = await accept(phone.token, (await offer(user.token)).body.id as string, 201);
    const companionToken = claim.body.accessToken as string;
    const companionId = (await me(companionToken)).authSessionId;
    const status = record<{ companionId: string; connected: boolean }>(prepare, 'companion:status');
    const calibrations = record<{ companionId: string; deviceLabel: string }>(
      prepare,
      'companion:calibration',
    );
    const companion = await connect(companionToken, 'CAMERA_COMPANION');
    await expect.poll(() => status.length).toBe(1);
    expect(status[0]).toMatchObject({ companionId, connected: true });

    const channel = { noise: 0.02, noiseHigh: 0.05, work: 0.4 };
    const handSamples = { translation: channel, articulation: channel, quality: 'GOOD', fps: 15 };
    companion.emit('companion:calibration', {
      handSamples,
      deviceLabel: 'android:Pixel 8',
      algorithmVersion: 1,
    });
    await expect.poll(() => calibrations.length).toBe(1);
    expect(calibrations[0]).toMatchObject({ companionId, deviceLabel: 'android:Pixel 8' });

    const profiles = record<{ profileId: string }>(companion, 'companion:hand-profile');
    const profileId = randomUUID();
    prepare.emit('companion:hand-profile', {
      companionId,
      profileId,
      handSamples,
      deviceLabel: 'android:Pixel 8',
      algorithmVersion: 1,
    });
    await expect.poll(() => profiles.length).toBe(1);
    expect(profiles[0]?.profileId).toBe(profileId);

    // Another user's web socket cannot address this companion.
    const stranger = await activeUser();
    const foreign = await connect(stranger.token, 'WEB');
    foreign.emit('companion:hand-profile', {
      companionId,
      profileId: randomUUID(),
      handSamples,
      deviceLabel: 'android:Other',
      algorithmVersion: 1,
    });
    await settle();
    expect(profiles).toHaveLength(1);
  });

  it('BR-MON-23: only the session host can reset the companion check window', async () => {
    const setup = await boundCompanion();
    const resets = record<{ sessionId: string }>(setup.companion, 'companion:check-reset');
    const other = await connect(setup.user.token, 'WEB');
    other.emit('companion:check-reset', {
      companionId: setup.companionId,
      sessionId: setup.sessionId,
    });
    await settle();
    expect(resets).toHaveLength(0);
    setup.host.emit('companion:check-reset', {
      companionId: setup.companionId,
      sessionId: setup.sessionId,
    });
    await expect.poll(() => resets.length).toBe(1);
  });

  const channel = { noise: 0.02, noiseHigh: 0.05, work: 0.4 };
  const calibrationPayload = {
    handSamples: { translation: channel, articulation: channel, quality: 'GOOD', fps: 15 },
    deviceLabel: 'android:Pixel 8',
    algorithmVersion: 1,
  };

  it('BR-PAIR-03: a bound companion reconnects after the bind window and ends after COMPANION_MAX_HOURS', async () => {
    const setup = await boundCompanion();
    clock.advance((COMPANION_BIND_WINDOW_MINUTES + 1) * 60_000);
    setup.companion.disconnect();
    const again = await connect(setup.companionToken, 'CAMERA_COMPANION');
    expect(again.connected).toBe(true);
    // The sweep (which also cleans up earlier tests' companions) leaves this one alone.
    await companions.revokeStale();
    await settle();
    expect(again.connected).toBe(true);

    const dropped = new Promise<void>((resolve) => again.once('disconnect', () => resolve()));
    clock.advance(COMPANION_MAX_HOURS * 3_600_000);
    expect(await companions.revokeStale()).toBeGreaterThanOrEqual(1);
    await dropped;
  });

  it('BR-PAIR-03: an unbound companion is revoked once the bind window passes', async () => {
    const user = await activeUser();
    const phone = await androidDevice(user);
    const claim = await accept(phone.token, (await offer(user.token)).body.id as string, 201);
    const token = claim.body.accessToken as string;
    const early = await connect(token, 'CAMERA_COMPANION');
    early.disconnect();
    clock.advance((COMPANION_BIND_WINDOW_MINUTES + 1) * 60_000);
    expect(await companions.revokeStale()).toBeGreaterThanOrEqual(1);
    expect((await connectError(token, 'CAMERA_COMPANION')).code).toBe('FORBIDDEN');
  });

  it('FR-DEV-09: a re-offer for the active session binds at once; another user session is 404', async () => {
    const setup = await boundCompanion();
    const stranger = await activeUser();
    const foreign = await offer(stranger.token, { focusSessionId: setup.sessionId }, 404);
    expect(foreign.body.error.code).toBe('SESSION_NOT_FOUND');

    const reOffer = await offer(setup.user.token, { focusSessionId: setup.sessionId });
    const claim = await accept(setup.phone.token, reOffer.body.id as string, 201);
    expect(claim.body.sessionId).toBe(setup.sessionId);
    const status = record<{ connected: boolean; sessionId: string }>(
      setup.host,
      'companion:status',
    );
    await connect(claim.body.accessToken as string, 'CAMERA_COMPANION');
    await expect.poll(() => status.length).toBe(1);
    expect(status[0]).toMatchObject({ connected: true, sessionId: setup.sessionId });
  });

  it('FR-ATT-15: a bound companion calibration reaches only the session host', async () => {
    const setup = await boundCompanion();
    const atHost = record<{ companionId: string }>(setup.host, 'companion:calibration');
    const other = await connect(setup.user.token, 'WEB');
    const atOther = record(other, 'companion:calibration');
    setup.companion.emit('companion:calibration', calibrationPayload);
    await expect.poll(() => atHost.length).toBe(1);
    expect(atHost[0]?.companionId).toBe(setup.companionId);
    await settle();
    expect(atOther).toHaveLength(0);
  });

  it('realtime.md §3: more than four signals in one second are dropped (CR-0021)', async () => {
    const setup = await boundCompanion();
    const atHost = record(setup.host, 'companion:signal');
    const base = Date.now();
    for (let index = 0; index < 6; index += 1) {
      setup.companion.emit('companion:signal', {
        sessionId: setup.sessionId,
        at: base + index,
        handState: index % 2 ? 'IDLE' : 'WORKING',
        phoneDetected: null,
        handCheck: 'PASS',
        fps: 15,
      });
    }
    await expect.poll(() => atHost.length).toBe(4);
    await settle();
    expect(atHost).toHaveLength(4);
  });

  it('FR-DEV-09: a cancelled offer is closed on the phones and the web', async () => {
    const user = await activeUser();
    const phone = await androidDevice(user);
    const host = await connect(user.token, 'WEB');
    const phoneSocket = await connect(phone.token, 'ANDROID');
    const closed = [host, phoneSocket].map((socket) =>
      record<{ reason: string }>(socket, 'companion:offer-closed'),
    );
    const created = await offer(user.token);
    await http
      .delete(`/api/v1/companion-offers/${created.body.id as string}`)
      .set(web)
      .set(auth(user.token))
      .expect(204);
    for (const seen of closed) {
      await expect.poll(() => seen.length).toBe(1);
      expect(seen[0]?.reason).toBe('CANCELLED');
    }
    // Phones cannot cancel offers (permissions.md §4).
    const another = await offer(user.token);
    await http
      .delete(`/api/v1/companion-offers/${another.body.id as string}`)
      .set(android)
      .set(auth(phone.token))
      .expect(403);
  });

  it('realtime.md §2: hand profiles from a phone socket are dropped', async () => {
    const user = await activeUser();
    const phone = await androidDevice(user);
    const claim = await accept(phone.token, (await offer(user.token)).body.id as string, 201);
    const companionToken = claim.body.accessToken as string;
    const companionId = (await me(companionToken)).authSessionId;
    const companion = await connect(companionToken, 'CAMERA_COMPANION');
    const profiles = record(companion, 'companion:hand-profile');
    const phoneSocket = await connect(phone.token, 'ANDROID');
    phoneSocket.emit('companion:hand-profile', {
      companionId,
      profileId: randomUUID(),
      ...calibrationPayload,
    });
    await settle();
    expect(profiles).toHaveLength(0);
  });

  it('FR-DEV-07: removing the accepting phone ends its companion', async () => {
    const setup = await boundCompanion();
    await connection.db
      .update(devices)
      .set({ revokedAt: clock.now() })
      .where(eq(devices.id, setup.phone.deviceId));
    setup.companion.disconnect();
    expect((await connectError(setup.companionToken, 'CAMERA_COMPANION')).code).toBe('FORBIDDEN');
  });
});
