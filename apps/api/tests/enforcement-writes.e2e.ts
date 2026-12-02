import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import {
  auditLogs,
  createDb,
  distractionEvents,
  enforcementOverrides,
  focusSessions,
  presets,
  productivityGoals,
  userPreferences,
  users,
  webAllowlistEntries,
} from '@fokuslah/db';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { EMERGENCY_UNLOCK_PHRASES, WEB_ALLOWLIST_MAX } from '@fokuslah/shared';
import { FakeClock } from '../src/common/clock/clock';
import { EnforcementInterceptsService } from '../src/modules/enforcement/enforcement-intercepts.service';
import { EnforcementOverridesService } from '../src/modules/enforcement/enforcement-overrides.service';
import { EnforcementPolicyService } from '../src/modules/enforcement/enforcement-policy.service';
import { EnforcementWritesRepository } from '../src/modules/enforcement/enforcement-writes.repository';
import { testTargets } from './fixtures/targets';

describe('M7-01 owner-scoped enforcement writes on PostgreSQL', () => {
  const { NODE_ENV, DATABASE_URL_TEST, REDIS_URL_TEST } = process.env;
  const targets = testTargets({ NODE_ENV, DATABASE_URL_TEST, REDIS_URL_TEST });
  if (NODE_ENV !== 'test' || process.env.DATABASE_URL !== targets.database)
    throw new Error('Run enforcement writes only with the isolated API e2e harness');
  const connection = createDb(targets.database);
  const db = connection.db;
  const repo = new EnforcementWritesRepository(db);
  const clock = new FakeClock(new Date('2027-01-01T15:59:59.500Z'));
  const policy = new EnforcementPolicyService(repo, clock);
  const overrides = new EnforcementOverridesService(repo, clock);
  const intercepts = new EnforcementInterceptsService(repo, clock);
  const createdOwners: string[] = [],
    createdPresets: string[] = [];
  async function owner() {
    const id = randomUUID();
    await db
      .insert(users)
      .values({
        id,
        email: id + '@example.test',
        passwordHash: 'fixture',
        displayName: 'Test',
        role: 'USER',
        termsVersion: 'test',
        termsAcceptedAt: clock.now(),
      });
    createdOwners.push(id);
    await db
      .insert(userPreferences)
      .values({ ...DEFAULT_PREFERENCES, userId: id, locale: 'ms', timezone: 'Asia/Kuala_Lumpur' });
    return id;
  }
  async function session(userId: string) {
    const id = randomUUID(),
      startedAt = clock.now();
    await db
      .insert(focusSessions)
      .values({
        id,
        userId,
        name: 'Test',
        category: 'STUDY',
        isMonitored: false,
        monitoringConfig: { ...DEFAULT_PREFERENCES.monitoringDefaults, components: [] },
        timerConfig: DEFAULT_PREFERENCES.focusDefaults,
        status: 'ACTIVE',
        runState: 'RUNNING',
        currentPhase: 'FOCUS',
        currentCycle: 1,
        startedAt,
        phaseStartedAt: startedAt,
        phasePlannedSeconds: 1500,
        phaseElapsedSeconds: 0,
        runStateChangedAt: startedAt,
        localDate: '2027-01-01',
      });
    return id;
  }
  async function preset(items: string[]) {
    const id = randomUUID();
    await db
      .insert(presets)
      .values({ id, key: 'm7-' + id, kind: 'ALLOWLIST_SITES', nameKey: 'presets.test', items });
    createdPresets.push(id);
    return id;
  }
  afterAll(async () => {
    try {
      for (const id of createdOwners) {
        await db.delete(auditLogs).where(eq(auditLogs.userId, id));
        await db.delete(users).where(eq(users.id, id));
      }
      for (const id of createdPresets) await db.delete(presets).where(eq(presets.id, id));
    } finally {
      await connection.close();
    }
  });

  it('requires an owned DAILY goal, preserves unrelated settings on PATCH', async () => {
    const id = await owner(),
      other = await owner();
    await db
      .insert(productivityGoals)
      .values({ userId: other, period: 'DAILY', targetMinutes: 30 });
    expect(await policy.getSettings(id)).toEqual({
      dailyAccountabilityEnabled: false,
      focusModeEnabled: false,
      webStrategy: 'BLOCKLIST',
    });
    await expect(
      policy.updateSettings(id, { dailyAccountabilityEnabled: true }),
    ).rejects.toMatchObject({ code: 'ENFORCEMENT_DAILY_GOAL_REQUIRED' });
    await db.insert(productivityGoals).values({ userId: id, period: 'DAILY', targetMinutes: 45 });
    await policy.updateSettings(id, { webStrategy: 'ALLOWLIST', focusModeEnabled: true });
    expect(await policy.updateSettings(id, { dailyAccountabilityEnabled: true })).toEqual({
      dailyAccountabilityEnabled: true,
      focusModeEnabled: true,
      webStrategy: 'ALLOWLIST',
    });
    expect(await policy.getSettings(other)).toMatchObject({ dailyAccountabilityEnabled: false });
  });

  it('normalizes and independently copies only active allowlist presets; hides foreign IDs', async () => {
    const id = await owner(),
      other = await owner();
    const entry = await policy.createAllowlist(id, {
      domain: 'https://learn.example.co.uk/lecture',
    });
    expect(entry.domain).toBe('example.co.uk');
    await expect(policy.createAllowlist(id, { domain: 'example.co.uk' })).rejects.toMatchObject({
      code: 'ALLOWLIST_ENTRY_EXISTS',
    });
    await expect(policy.deleteAllowlist(other, entry.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    const source = await preset(['example.co.uk', 'math.example.com', 'example.com']);
    expect(await policy.copyAllowlist(id, source)).toMatchObject([
      { domain: 'example.com', presetId: source },
    ]);
    expect(await policy.copyAllowlist(id, source)).toEqual([]);
    await db
      .update(presets)
      .set({ isActive: false, items: ['changed.com'] })
      .where(eq(presets.id, source));
    await expect(policy.copyAllowlist(other, source)).rejects.toMatchObject({
      code: 'PRESET_NOT_FOUND',
    });
    expect((await policy.listAllowlist(id)).map((e) => e.domain)).toEqual([
      'example.co.uk',
      'example.com',
    ]);
    expect(await policy.listAllowlist(other)).toEqual([]);
    await policy.deleteAllowlist(id, entry.id);
    expect(await policy.listAllowlist(id)).toHaveLength(1);
  });

  it('makes over-limit preset copies atomic and never exceeds 200 under concurrent requests', async () => {
    const id = await owner(),
      source = await preset(['first.com', 'second.com']);
    await db
      .insert(webAllowlistEntries)
      .values(
        Array.from({ length: WEB_ALLOWLIST_MAX - 1 }, (_, i) => ({
          userId: id,
          domain: 'fixture-' + i + '.com',
        })),
      );
    await expect(policy.copyAllowlist(id, source)).rejects.toMatchObject({
      code: 'ALLOWLIST_LIMIT',
    });
    const writes = await Promise.allSettled(
      ['first.com', 'second.com'].map((domain) => policy.createAllowlist(id, { domain })),
    );
    expect(writes.filter((r) => r.status === 'rejected')).toMatchObject([
      { reason: { code: 'ALLOWLIST_LIMIT' } },
    ]);
    expect(await policy.listAllowlist(id)).toHaveLength(WEB_ALLOWLIST_MAX);
  });

  it('issues temporary unlocks only in a break or manual pause, never marking hadOverride', async () => {
    const id = await owner();
    const denied = () =>
      expect(overrides.temporary(id, 15)).rejects.toMatchObject({
        code: 'ENFORCEMENT_UNLOCK_NOT_ALLOWED',
      });
    await denied();
    const sid = await session(id);
    await denied();
    const owned = eq(focusSessions.id, sid);
    await db
      .update(focusSessions)
      .set({ runState: 'PAUSED', pauseReason: 'EXTENSION_DISCONNECTED' })
      .where(owned);
    await denied();
    await db.update(focusSessions).set({ pauseReason: 'USER' }).where(owned);
    await overrides.temporary(id, 15);
    await db
      .update(focusSessions)
      .set({ currentPhase: 'SHORT_BREAK', runState: 'RUNNING', pauseReason: null })
      .where(owned);
    await overrides.temporary(id, 1);
    expect(
      await db
        .select({ kind: enforcementOverrides.kind, endsAt: enforcementOverrides.endsAt })
        .from(enforcementOverrides)
        .where(eq(enforcementOverrides.userId, id))
        .orderBy(enforcementOverrides.endsAt),
    ).toEqual([
      { kind: 'TEMPORARY_UNLOCK', endsAt: new Date(+clock.now() + 60_000) },
      { kind: 'TEMPORARY_UNLOCK', endsAt: new Date(+clock.now() + 900_000) },
    ]);
    expect(
      await db.select({ marked: focusSessions.hadOverride }).from(focusSessions).where(owned),
    ).toEqual([{ marked: false }]);
  });

  it('atomically enforces the localized emergency quota, audits without content and resets at local midnight', async () => {
    const id = await owner(),
      sid = await session(id);
    await expect(
      overrides.emergency(id, EMERGENCY_UNLOCK_PHRASES.en, 'USER'),
    ).rejects.toMatchObject({ code: 'ENFORCEMENT_PHRASE_MISMATCH' });
    const unlock = () =>
      overrides.emergency(id, ' ' + EMERGENCY_UNLOCK_PHRASES.ms.toUpperCase() + ' ', 'USER');
    const attempts = await Promise.allSettled(Array.from({ length: 4 }, unlock));
    expect(attempts.filter((r) => r.status === 'rejected')).toMatchObject([
      { reason: { code: 'ENFORCEMENT_UNLOCK_LIMIT' } },
    ]);
    const rows = await db
      .select()
      .from(enforcementOverrides)
      .where(eq(enforcementOverrides.userId, id));
    expect(rows).toHaveLength(3);
    const audit = await db.select().from(auditLogs).where(eq(auditLogs.userId, id));
    expect(audit.map((r) => r.entityId).sort()).toEqual(rows.map((r) => r.id).sort());
    for (const r of audit)
      expect(r).toMatchObject({
        action: 'ENFORCEMENT_EMERGENCY_UNLOCK',
        details: null,
        ipHash: null,
      });
    expect(
      await db
        .select({ marked: focusSessions.hadOverride })
        .from(focusSessions)
        .where(eq(focusSessions.id, sid)),
    ).toEqual([{ marked: true }]);
    clock.advance(1000);
    await unlock();
  });

  it('deduplicates concurrent and out-of-order intercepts, including retries, without recording private context', async () => {
    const id = await owner(),
      other = await owner(),
      start = clock.now();
    const event = (at: number, target = 'example.com') => ({
      id: randomUUID(),
      platform: 'WEB' as const,
      target,
      occurredAt: new Date(+start + at).toISOString(),
    });
    const first = event(-60_000),
      atBoundary = event(60_000);
    expect(await intercepts.record(id, { events: [first] })).toEqual({ accepted: 0 });
    const sid = await session(id);
    clock.advance(120_000);
    expect(await intercepts.record(id, { events: [atBoundary, event(59_999), first] })).toEqual({
      accepted: 2,
    });
    expect(
      await intercepts.record(id, {
        events: [{ ...first, occurredAt: clock.now().toISOString() }],
      }),
    ).toEqual({ accepted: 0 });
    const two = await Promise.all(
      [1, 2].map(() => intercepts.record(id, { events: [event(120_000)] })),
    );
    expect(two.map((r) => r.accepted).sort()).toEqual([0, 1]);
    await session(other);
    expect(await intercepts.record(other, { events: [event(120_000)] })).toEqual({ accepted: 1 });
    expect(() =>
      intercepts.record(id, { events: [event(120_000, 'example.com/?token=private')] }),
    ).toThrow();
    const rows = await db
      .select()
      .from(distractionEvents)
      .where(eq(distractionEvents.userId, id))
      .orderBy(distractionEvents.startedAt);
    expect(rows.map((r) => +r.startedAt)).toEqual([+start, +start + 60_000, +start + 120_000]);
    for (const row of rows)
      expect(row).toMatchObject({
        kind: 'INTERCEPT',
        source: 'BLOCKED_SITE',
        target: 'example.com',
        platform: 'WEB',
        sessionId: sid,
        endedAt: row.startedAt,
      });
  });
});
