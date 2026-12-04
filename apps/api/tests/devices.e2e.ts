import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { authSessions, devices, users, type Database } from '@fokuslah/db';
import { DEVICE_ACTIVE_MAX, type AuthClientType } from '@fokuslah/shared';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { io } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { API_ENV, type ApiEnv } from '../src/config/env';
import { configureHttp } from '../src/http';
import { DB } from '../src/infrastructure/database/database.module';
import { AuthTokenService } from '../src/modules/auth/auth-token.service';

describe('M7-02 device registration / AC-DEV-10', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const owners = new Set<string>();
  const path = '/api/v1/devices';
  let app: NestExpressApplication,
    db: Database,
    http: ReturnType<typeof request>,
    env: ApiEnv,
    tokens: AuthTokenService;
  let owner: string, sid: string;
  const clock = new FakeClock(now);
  const makeOwner = async () => {
    const id = randomUUID();
    await db.insert(users).values({
      id,
      email: id + '@example.test',
      passwordHash: 'fixture',
      displayName: 'Fixture',
      termsVersion: 'test',
      termsAcceptedAt: now,
      status: 'ACTIVE',
      emailVerifiedAt: now,
    });
    owners.add(id);
    return id;
  };
  const login = async (userId: string, clientType: AuthClientType = 'EXTENSION') => {
    const id = randomUUID();
    await db.insert(authSessions).values({
      id,
      userId,
      clientType,
      familyId: randomUUID(),
      refreshTokenHash: randomUUID(),
      expiresAt: new Date(+now + 86400000),
      lastUsedAt: now,
    });
    return id;
  };
  const token = (id = owner, authSessionId = sid, clientType: AuthClientType = 'EXTENSION') =>
    tokens.signAccessToken({ id, authSessionId, clientType, role: 'USER', status: 'ACTIVE' })
      .accessToken;
  const payload = (platform: 'CHROME' | 'FIREFOX' = 'CHROME') => ({
    installationId: randomUUID(),
    type: 'BROWSER_EXTENSION',
    platform,
    name: 'Study browser',
    appVersion: '1.0',
  });
  const post = (body: object, t = token()) =>
    http
      .post(path)
      .set('Authorization', 'Bearer ' + t)
      .send(body);
  const rows = (userId = owner) => db.select().from(devices).where(eq(devices.userId, userId));
  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = m.createNestApplication<NestExpressApplication>({ logger: false });
    configureHttp(app);
    await app.listen(0, '127.0.0.1');
    db = app.get(DB);
    tokens = app.get(AuthTokenService);
    env = app.get(API_ENV);
    http = request(app.getHttpServer());
  });
  beforeEach(async () => {
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    clock.setNow(now);
    owner = await makeOwner();
    sid = await login(owner);
  });
  afterEach(async () => {
    env.FEATURE_BROWSER_ENFORCEMENT = false;
    for (const id of owners) await db.delete(users).where(eq(users.id, id));
    owners.clear();
  });
  afterAll(async () => app?.close());
  it('regression: JWT rotation keeps a registered device online until its last socket closes (FR-DEV-06)', async () => {
    const device = (await post(payload()).expect(201)).body as { id: string };
    const url = await app.getUrl();
    const makeSocket = (access: string, requireRegisteredDevice = false) =>
      io(url, {
        auth: { token: access, requireRegisteredDevice },
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
        autoConnect: false,
      });
    const waitForConnect = (client: ReturnType<typeof io>) =>
      new Promise<void>((resolve, reject) => {
        client.once('connect', resolve);
        client.once('connect_error', reject);
        client.connect();
      });
    const observer = makeSocket(token(owner, await login(owner, 'WEB'), 'WEB'));
    const previous = makeSocket(token(), true);
    const events: boolean[] = [];
    observer.on('device:presence', (event: { deviceId: string; online: boolean }) => {
      if (event.deviceId === device.id) events.push(event.online);
    });
    await waitForConnect(observer);
    clock.advance(1000);
    const replacement = makeSocket(token(), true);
    const rejected = makeSocket(token(owner, await login(owner)), true);
    try {
      await expect(waitForConnect(rejected)).rejects.toThrow('Registered device required');
      await waitForConnect(previous);
      await expect.poll(() => [...events]).toEqual([true]);
      await waitForConnect(replacement);
      clock.advance(1000);
      previous.disconnect();
      await expect
        .poll(async () => (await rows())[0]?.lastSeenAt?.toISOString())
        .toBe(clock.now().toISOString());
      const online = await http
        .get(path)
        .set('Authorization', 'Bearer ' + token())
        .expect(200);
      expect(online.body).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: device.id, online: true })]),
      );
      expect(events).toEqual([true]);
      replacement.disconnect();
      await expect.poll(() => [...events]).toEqual([true, false]);
    } finally {
      observer.disconnect();
      previous.disconnect();
      replacement.disconnect();
      rejected.disconnect();
    }
  });
  it('checks the flag and signed client before registration, and validates the browser-only request', async () => {
    const body = payload();
    await http.post(path).send(body).expect(401);
    env.FEATURE_BROWSER_ENFORCEMENT = false;
    // Send a valid registration so DTO validation does not mask the policy check.
    expect((await post(body).expect(404)).body.error.code).toBe('FEATURE_DISABLED');
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    for (const client of ['WEB', 'CAMERA_COMPANION', 'ANDROID'] as const) {
      const denied = await post(body, token(owner, sid, client))
        .set('x-client-type', 'EXTENSION')
        .expect(403);
      expect(denied.body.error.code).toBe('FORBIDDEN');
    }
    for (const invalid of [
      { ...body, platform: 'ANDROID' },
      { ...body, installationId: 'not-a-uuid' },
      { ...body, userId: owner },
      { ...body, fcmToken: 'not-accepted' },
    ])
      await post(invalid).expect(400);
    expect(await rows()).toHaveLength(0);
  });
  it('M7-05: browser settings sees only its own non-revoked registrations, without presence or Android data', async () => {
    const web = token(owner, await login(owner, 'WEB'), 'WEB');
    const read = (auth: string) =>
      http.get(path + '/browser-installations').set('Authorization', 'Bearer ' + auth);
    const other = await makeOwner();
    const chrome = (await post(payload()).expect(201)).body;
    const firefox = (await post(payload('FIREFOX')).expect(201)).body;
    const revoked = (await post(payload()).expect(201)).body;
    await db.update(devices).set({ revokedAt: now }).where(eq(devices.id, revoked.id));
    await post(payload(), token(other, await login(other))).expect(201);
    await db.insert(devices).values({
      userId: owner,
      installationId: randomUUID(),
      type: 'ANDROID',
      platform: 'ANDROID',
      name: 'Phone',
      appVersion: '1',
      lastSeenAt: now,
      capabilities: [],
    });
    await http.get(path + '/browser-installations').expect(401);
    await read(token()).expect(403);
    const installations = (await read(web).expect('Cache-Control', 'no-store').expect(200)).body;
    expect(installations).toEqual(
      [chrome, firefox].map((device) => ({
        id: device.id,
        name: device.name,
        platform: device.platform,
        appVersion: device.appVersion,
        lastSeenAt: device.lastSeenAt,
        online: expect.any(Boolean),
      })),
    );
    env.FEATURE_BROWSER_ENFORCEMENT = false;
    expect((await read(web).expect(404)).body.error.code).toBe('FEATURE_DISABLED');
  });

  it.each(['CHROME', 'FIREFOX'] as const)(
    'returns one stable device for concurrent and sequential %s registrations',
    async (platform) => {
      const body = payload(platform);
      const responses = await Promise.all(Array.from({ length: 4 }, () => post(body).expect(201)));
      const saved = responses[0].body;
      expect(responses.every((r) => r.body.id === saved.id)).toBe(true);
      expect((await post(body).expect('Cache-Control', 'no-store').expect(201)).body).toEqual(
        saved,
      );
      expect(saved).toMatchObject({
        type: 'BROWSER_EXTENSION',
        platform,
        name: body.name,
        appVersion: body.appVersion,
        revokedAt: null,
      });
      expect(Object.keys(saved).sort()).toEqual(
        [
          'id',
          'type',
          'platform',
          'name',
          'appVersion',
          'capabilities',
          'lastSeenAt',
          'revokedAt',
          'createdAt',
          'updatedAt',
        ].sort(),
      );
      expect(await rows()).toMatchObject([
        { id: saved.id, userId: owner, installationId: body.installationId, authSessionId: sid },
      ]);
    },
  );
  it('scopes the installation to its owner and checks the current live extension auth session', async () => {
    const body = payload(),
      other = await makeOwner(),
      otherSid = await login(other);
    const a = (await post(body).expect(201)).body;
    const b = (await post(body, token(other, otherSid)).expect(201)).body;
    expect(a.id).not.toBe(b.id);
    for (const invalid of [otherSid, randomUUID(), await login(owner, 'WEB')])
      await post(body, token(owner, invalid)).expect(401);
    await db.update(authSessions).set({ expiresAt: now }).where(eq(authSessions.id, sid));
    await post(body).expect(401);
    expect(await rows()).toMatchObject([{ id: a.id, authSessionId: sid }]);
    expect(await rows(other)).toMatchObject([{ id: b.id, authSessionId: otherSid }]);
  });
  it.each(['signed out', 'expired'])(
    'only moves an active browser to a new login once its previous session has %s',
    async (mode) => {
      const body = payload(),
        newSid = await login(owner),
        fresh = token(owner, newSid);
      const first = (await post(body).expect(201)).body;
      expect((await post(body, fresh).expect(409)).body.error.code).toBe('CONFLICT');
      expect(await rows()).toMatchObject([{ id: first.id, authSessionId: sid }]);
      if (mode === 'expired') {
        await db.update(authSessions).set({ expiresAt: now }).where(eq(authSessions.id, sid));
      } else {
        await http
          .post('/api/v1/auth/logout')
          .set('Authorization', 'Bearer ' + token())
          .expect(204);
      }
      expect((await post(body, fresh).expect(201)).body.id).toBe(first.id);
      await post(body).expect(401);
      expect(await rows()).toMatchObject([{ id: first.id, authSessionId: newSid }]);
    },
  );
  it('never revives an explicitly removed device or overwrites its platform', async () => {
    const body = payload();
    const { id } = (await post(body).expect(201)).body;
    await post({ ...body, platform: 'FIREFOX' }).expect(409);
    await db
      .update(devices)
      .set({ revokedAt: now })
      .where(and(eq(devices.userId, owner), eq(devices.id, id)));
    for (const auth of [token(), token(owner, await login(owner))])
      expect((await post(body, auth).expect(404)).body.error.code).toBe('DEVICE_NOT_FOUND');
    expect(await rows()).toMatchObject([
      { id, revokedAt: now, authSessionId: sid, platform: 'CHROME' },
    ]);
  });
  it('leaves incompatible registry records untouched', async () => {
    const other = await makeOwner(),
      foreignSession = await login(other);
    const android = payload(),
      inconsistent = payload();
    await db.insert(devices).values([
      {
        userId: owner,
        type: 'ANDROID',
        platform: 'ANDROID',
        installationId: android.installationId,
        name: 'Phone',
        appVersion: '1',
        lastSeenAt: now,
        capabilities: [],
      },
      {
        userId: owner,
        type: 'BROWSER_EXTENSION',
        platform: 'CHROME',
        installationId: inconsistent.installationId,
        name: 'Browser',
        appVersion: '1',
        lastSeenAt: now,
        capabilities: [],
        authSessionId: foreignSession,
      },
    ]);
    const before = await rows();
    for (const body of [android, inconsistent])
      expect((await post(body).expect(409)).body.error.code).toBe('CONFLICT');
    expect(await rows()).toEqual(expect.arrayContaining(before));
    expect(await rows()).toHaveLength(2);
  });
  it('serializes the last available slot across platforms and lets an existing browser retry at capacity', async () => {
    const body = payload();
    const { id } = (await post(body).expect(201)).body;
    await db.insert(devices).values(
      Array.from({ length: DEVICE_ACTIVE_MAX - 2 }, () => ({
        userId: owner,
        type: 'ANDROID' as const,
        platform: 'ANDROID' as const,
        installationId: randomUUID(),
        name: 'Test phone',
        appVersion: '1.0',
        capabilities: [],
        lastSeenAt: now,
      })),
    );
    const r = await Promise.all([post(payload()), post(payload('FIREFOX'))]);
    expect(r.map((x) => x.status).sort()).toEqual([201, 409]);
    expect(r.find((x) => x.status === 409)?.body.error.code).toBe('DEVICE_LIMIT');
    expect((await post(body).expect(201)).body.id).toBe(id);
    expect(await rows()).toHaveLength(DEVICE_ACTIVE_MAX);
  });
});
