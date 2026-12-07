import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  authSessions,
  dailyStats,
  devices,
  distractionTargets,
  enforcementSettings,
  focusSessions,
  productivityGoals,
  users,
  type Database,
} from '@fokuslah/db';
import { eq } from 'drizzle-orm';
import type { AuthClientType } from '@fokuslah/shared';
import request from 'supertest';
import type Redis from 'ioredis';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { API_ENV, type ApiEnv } from '../src/config/env';
import { configureHttp } from '../src/http';
import { DB } from '../src/infrastructure/database/database.module';
import { RealtimeEmitter } from '../src/infrastructure/realtime/realtime-emitter';
import { REDIS } from '../src/infrastructure/redis/redis.module';
import { AuthTokenService } from '../src/modules/auth/auth-token.service';
import { EnforcementStateReader } from '../src/modules/enforcement/enforcement-state.reader';
import { screenFixture } from './fixtures/screen-check';

describe('M7-01 browser-only enforcement HTTP boundary', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  let app: NestExpressApplication,
    db: Database,
    http: ReturnType<typeof request>,
    env: ApiEnv,
    tokens: AuthTokenService,
    owner: Awaited<ReturnType<typeof screenFixture>>;
  const created = new Set<string>();
  const fixture = async () => {
    const f = await screenFixture(db, tokens, now);
    created.add(f.id);
    return f;
  };
  const registerBrowser = async (userId: string) => {
    const [extension] = await db
      .insert(devices)
      .values({
        userId,
        type: 'BROWSER_EXTENSION',
        platform: 'CHROME',
        installationId: randomUUID(),
        name: 'CR-0051 browser',
        appVersion: '0.1.0',
        lastSeenAt: now,
        capabilities: [],
      })
      .returning({ id: devices.id });
    if (!extension) throw new Error('Browser fixture registration failed');
    return extension;
  };
  const headers = (clientType: AuthClientType = 'WEB', f = owner, sid = f.authSessionId) => ({
    Authorization:
      'Bearer ' +
      tokens.signAccessToken({
        id: f.id,
        authSessionId: sid,
        role: 'USER',
        status: 'ACTIVE',
        clientType,
      }).accessToken,
  });
  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(new FakeClock(now))
      .compile();
    app = m.createNestApplication<NestExpressApplication>({ logger: false });
    configureHttp(app);
    await app.init();
    db = app.get(DB);
    tokens = app.get(AuthTokenService);
    env = app.get(API_ENV);
    http = request(app.getHttpServer());
  });
  beforeEach(async () => {
    // These browser boundary assertions must not depend on the workstation's flags.
    env.FEATURE_BROWSER_ENFORCEMENT = false;
    env.FEATURE_ENFORCEMENT = false;
    owner = await fixture();
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    env.FEATURE_BROWSER_ENFORCEMENT = false;
    for (const id of created) await db.delete(users).where(eq(users.id, id));
    created.clear();
  });
  afterAll(async () => app?.close());
  const base = '/api/v1/enforcement';
  it('rejects anonymous, off, Android and companion callers; platform comes from the signed token', async () => {
    await http.get(base + '/state').expect(401);
    for (const client of ['WEB', 'EXTENSION', 'ANDROID'] as const)
      expect(
        (
          await http
            .get(base + '/state')
            .set(headers(client))
            .expect(404)
        ).body.error.code,
      ).toBe('FEATURE_DISABLED');
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    await http
      .get(base + '/state')
      .set(headers('ANDROID'))
      .set('x-client-type', 'EXTENSION')
      .expect(404);
    await http
      .get(base + '/state')
      .set(headers('CAMERA_COMPANION'))
      .expect(403);
    await http
      .post(base + '/ack')
      .set(headers('WEB'))
      .set('x-client-type', 'EXTENSION')
      .send({})
      .expect(403);
    await http
      .post(base + '/intercepts')
      .set(headers('EXTENSION'))
      .send({
        events: [
          {
            id: randomUUID(),
            occurredAt: now.toISOString(),
            platform: 'ANDROID',
            target: 'com.example',
          },
        ],
      })
      .expect(404);
  });
  it('CR-0051: enforces browser Focus Mode for unsaved and legacy off policies without rewriting either', async () => {
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    const other = await fixture();
    const reader = app.get(EnforcementStateReader);
    const settingsRows = () =>
      db.select().from(enforcementSettings).where(eq(enforcementSettings.userId, owner.id));

    expect(await settingsRows()).toEqual([]);
    expect(
      (
        await http
          .get(base + '/settings')
          .set(headers())
          .expect(200)
      ).body,
    ).toEqual({
      focusModeEnabled: true,
      webStrategy: 'BLOCKLIST',
      dailyAccountabilityEnabled: false,
    });
    expect(await settingsRows()).toEqual([]);
    expect(
      (
        await http
          .get(base + '/state')
          .set(headers())
          .expect(200)
      ).body,
    ).toMatchObject({
      focusLock: { active: true },
      dailyLock: { active: false },
      web: { mode: 'BLOCKLIST' },
      android: { active: false },
    });
    expect(await reader.configuredOwners(undefined, 100, false)).not.toContain(owner.id);
    expect(await reader.configuredOwners(undefined, 100, true)).not.toContain(owner.id);
    await registerBrowser(owner.id);
    await registerBrowser(other.id);
    const ordered = [owner.id, other.id].sort();
    expect(await reader.configuredOwners(undefined, 1, true)).toEqual(ordered.slice(0, 1));
    expect(await reader.configuredOwners(ordered[0], 1, true)).toEqual(ordered.slice(1));

    await http
      .patch(base + '/settings')
      .set(headers())
      .send({ focusModeEnabled: false })
      .expect(200);
    expect(
      (
        await http
          .get(base + '/settings')
          .set(headers())
          .expect(200)
      ).body.focusModeEnabled,
    ).toBe(false);
    expect(
      (
        await http
          .get(base + '/state')
          .set(headers())
          .expect(200)
      ).body.focusLock.active,
    ).toBe(true);
    expect(await reader.configuredOwners(undefined, 100, true)).toContain(owner.id);
    expect(await settingsRows()).toEqual([
      expect.objectContaining({
        focusModeEnabled: false,
        dailyAccountabilityEnabled: false,
        androidFocusEnabled: false,
        androidDailyEnabled: false,
      }),
    ]);
    const initialized = await http
      .patch(base + '/settings')
      .set(headers('WEB', other))
      .send({ webStrategy: 'BLOCKLIST' })
      .expect(200);
    expect(initialized.body.focusModeEnabled).toBe(true);
  });

  it.each([false, true])(
    'CR-0051: automatic browser locks do not enter Android policy (browser flag %s)',
    async (browserFlag) => {
      env.FEATURE_BROWSER_ENFORCEMENT = browserFlag;
      env.FEATURE_ENFORCEMENT = true;
      await db
        .insert(productivityGoals)
        .values({ userId: owner.id, period: 'DAILY', targetMinutes: 30 });
      const push = vi.spyOn(app.get(RealtimeEmitter), 'toEnforcementAndroid');
      const state = await http
        .get(base + '/state')
        .set(headers('ANDROID'))
        .expect(200);
      expect(state.body).toMatchObject({
        focusLock: { active: false },
        dailyLock: { active: false },
        web: { mode: 'OFF' },
        android: { active: false },
      });
      expect(push).toHaveBeenCalledWith(
        owner.id,
        expect.objectContaining({
          focusLock: { active: false },
          android: expect.objectContaining({ active: false }),
        }),
      );
      if (browserFlag) {
        const web = await http
          .get(base + '/state')
          .set(headers('EXTENSION'))
          .expect(200);
        expect(web.body.focusLock.active).toBe(true);
        expect(web.body.dailyLock.active).toBe(true);
        expect(web.body.version).toBe(state.body.version);
      }
    },
  );

  it('validates goal and unlock gates, commits owner rules, increments version, and masks Android', async () => {
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    const auth = headers(),
      allow = '/api/v1/web-allowlist';
    const get = () =>
      http
        .get(base + '/state')
        .set(auth)
        .expect('Cache-Control', 'no-store')
        .expect(200);
    const first = await get();
    expect(
      (
        await http
          .patch(base + '/settings')
          .set(auth)
          .send({ dailyAccountabilityEnabled: true })
          .expect(422)
      ).body.error.code,
    ).toBe('ENFORCEMENT_DAILY_GOAL_REQUIRED');
    await http
      .patch(base + '/settings')
      .set(auth)
      .send({ focusModeEnabled: true, webStrategy: 'ALLOWLIST' })
      .expect(200);
    expect(
      (
        await http
          .post(base + '/temporary-unlock')
          .set(auth)
          .send({ minutes: 1 })
          .expect(403)
      ).body.error.code,
    ).toBe('ENFORCEMENT_UNLOCK_NOT_ALLOWED');
    const row = (
      await http.post(allow).set(auth).send({ domain: 'https://www.notion.so/private' }).expect(201)
    ).body;
    expect(row.domain).toBe('notion.so');
    const latest = (await get()).body;
    expect(latest).toMatchObject({
      focusLock: { active: true },
      web: { mode: 'ALLOWLIST', allowedDomains: expect.arrayContaining(['notion.so']) },
      android: {
        active: false,
        blockedPackages: [],
        suppressNotifications: false,
        notificationSuppressionMode: 'BLOCKED_APPS',
      },
    });
    expect(latest.version).toBeGreaterThan(first.body.version);
    const other = headers('WEB', await fixture());
    expect((await http.get(allow).set(other).expect(200)).body).toEqual([]);
    await http
      .delete(allow + '/' + row.id)
      .set(other)
      .expect(404);
    await http
      .delete(allow + '/' + row.id)
      .set(auth)
      .expect(204);
  });
  it('AC-ENF-05: releases daily targets at 60 productive minutes, not at 30', async () => {
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    const userId = owner.id,
      auth = headers();
    await db.delete(focusSessions).where(eq(focusSessions.userId, userId));
    await db.insert(productivityGoals).values({ userId, period: 'DAILY', targetMinutes: 60 });
    await db.insert(distractionTargets).values({
      userId,
      type: 'DOMAIN',
      value: 'example.org',
      category: 'OTHER',
      blockUntilDailyGoal: true,
    });
    await db
      .insert(dailyStats)
      .values({ userId, localDate: '2026-01-01', productiveSeconds: 1800, focusSeconds: 1800 });
    await http
      .patch(base + '/settings')
      .set(auth)
      .send({ dailyAccountabilityEnabled: false, focusModeEnabled: false })
      .expect(200);
    const reader = app.get(EnforcementStateReader);
    expect(await reader.configuredOwners(undefined, 100, true)).not.toContain(userId);
    const extension = await registerBrowser(userId);
    expect(await reader.configuredOwners(undefined, 100, true)).toContain(userId);
    const state = async () =>
      (
        await http
          .get(base + '/state')
          .set(auth)
          .expect(200)
      ).body;
    const before = await state();
    expect(before).toMatchObject({
      dailyLock: { active: true, progressMinutes: 30, targetMinutes: 60 },
      web: { blockedDomains: ['example.org'] },
    });
    await db
      .update(dailyStats)
      .set({ productiveSeconds: 3600, focusSeconds: 3600 })
      .where(eq(dailyStats.userId, userId));
    const after = await state();
    expect(after).toMatchObject({
      dailyLock: { active: false, progressMinutes: 60, targetMinutes: 60 },
      web: { mode: 'OFF', blockedDomains: [] },
    });
    expect(after.version).toBeGreaterThan(before.version);
    await db.update(devices).set({ revokedAt: now }).where(eq(devices.id, extension.id));
    expect(await reader.configuredOwners(undefined, 100, true)).not.toContain(userId);
  });
  it('delivers current bound browser ACK once; ignores stale/future and rejects foreign or revoked devices', async () => {
    env.FEATURE_BROWSER_ENFORCEMENT = true;
    const sid = randomUUID(),
      deviceId = randomUUID(),
      auth = headers('EXTENSION', owner, sid);
    await db.insert(authSessions).values({
      id: sid,
      userId: owner.id,
      clientType: 'EXTENSION',
      familyId: randomUUID(),
      refreshTokenHash: randomUUID(),
      expiresAt: new Date(+now + 86400000),
      lastUsedAt: now,
    });
    await db.insert(devices).values({
      id: deviceId,
      userId: owner.id,
      type: 'BROWSER_EXTENSION',
      platform: 'CHROME',
      installationId: randomUUID(),
      name: 'Test',
      appVersion: 'test',
      lastSeenAt: now,
      authSessionId: sid,
      capabilities: [],
    });
    const notify = vi.spyOn(app.get(RealtimeEmitter), 'toEnforcementHost');
    const { version } = (
      await http
        .get(base + '/state')
        .set(auth)
        .expect(200)
    ).body;
    const ack = (v: number, h = auth) =>
      http
        .post(base + '/ack')
        .set(h)
        .send({ deviceId, version: v, applied: true, error: 'discarded-private-canary' });
    await ack(version - 1).expect(204);
    await ack(version + 1).expect(204);
    await ack(version, headers('EXTENSION', await fixture())).expect(404);
    await ack(version, headers('EXTENSION')).expect(404);
    expect(notify).not.toHaveBeenCalled();
    await ack(version).expect(204);
    await ack(version).expect(204);
    expect(notify.mock.calls).toEqual([
      [owner.id, { deviceId, version, applied: true, at: now.toISOString() }],
    ]);
    const redis = app.get<Redis>(REDIS);
    const key = `fokuslah:enforcement:ack:${owner.id}:${deviceId}`;
    expect(await redis.hgetall(key)).toEqual({
      version: String(version),
      applied: 'true',
      at: now.toISOString(),
    });
    expect(await redis.pttl(key)).toBeGreaterThan(0);
    await db.update(authSessions).set({ revokedAt: now }).where(eq(authSessions.id, sid));
    await ack(version).expect(404);
    await db.update(authSessions).set({ revokedAt: null }).where(eq(authSessions.id, sid));
    await db.update(devices).set({ revokedAt: now }).where(eq(devices.id, deviceId));
    await ack(version).expect(404);
  });
});
