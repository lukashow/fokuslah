import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WEB_ENFORCEMENT_SETTINGS,
  ENFORCEMENT_REFRESH_MINUTES,
  type EnforcementInput,
} from '@fokuslah/shared';
import { FakeClock } from '../../../common/clock/clock';
import type { ApiEnv } from '../../../config/env';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import type { EnforcementRefreshQueue } from '../enforcement-refresh.queue';
import type { EnforcementVersions, IssuedLease } from '../enforcement-versions';
import { EnforcementStateService } from '../enforcement-state.service';
import type { EnforcementStateReader } from '../enforcement-state.reader';

const at = new Date('2026-12-01T14:00:00Z');
const midnight = new Date('2026-12-01T16:00:00Z');
const owner = 'owner';
function setup(enabled = true) {
  const input: Omit<EnforcementInput, 'version'> = {
    settings: { ...DEFAULT_WEB_ENFORCEMENT_SETTINGS, focusModeEnabled: true },
    session: { id: 's', phase: 'FOCUS', runState: 'RUNNING' },
    daily: { targetMinutes: null, progressMinutes: 0, nextMidnight: midnight },
    targets: [
      { type: 'DOMAIN', value: 'youtube.com', blockInFocusMode: true, blockUntilDailyGoal: false },
    ],
    allowedDomains: [],
    overrides: [],
  };
  let lease: IssuedLease | null = null;
  const store = {
    read: vi.fn(async () => lease),
    current: vi.fn(async () => lease?.version ?? 0),
    issue: vi.fn(async (_owner: string, expected: number, v: IssuedLease) => {
      if ((lease?.version ?? 0) !== expected) return false;
      lease = v;
      return true;
    }),
  };
  const reader = { read: vi.fn(async () => input) };
  const queue = { schedule: vi.fn() };
  const wire = { toEnforcementBrowser: vi.fn() };
  const clock = new FakeClock(at);
  const service = new EnforcementStateService(
    { FEATURE_BROWSER_ENFORCEMENT: enabled } as ApiEnv,
    reader as unknown as EnforcementStateReader,
    store as unknown as EnforcementVersions,
    queue as unknown as EnforcementRefreshQueue,
    wire as unknown as RealtimeEmitter,
    clock,
  );
  return { service, store, reader, input, queue, wire, clock };
}
describe('FR-ENF-02 server leases', () => {
  it('does no work with browser flag off (including writes in already-released modules)', async () => {
    const t = setup(false);
    await t.service.changed(owner);
    await expect(t.service.get(owner)).rejects.toMatchObject({ code: 'FEATURE_DISABLED' });
    expect(t.store.read).not.toHaveBeenCalled();
    expect(t.wire.toEnforcementBrowser).not.toHaveBeenCalled();
  });
  it('returns the same issued version on reads; periodically extends the focus lease and never caches domains', async () => {
    const t = setup();
    const first = await t.service.get(owner);
    expect(first.web.blockedDomains).toEqual(['youtube.com']);
    expect(t.queue.schedule).toHaveBeenCalledWith(
      owner,
      +at + ENFORCEMENT_REFRESH_MINUTES * 60_000,
    );
    expect(JSON.stringify(t.store.issue.mock.calls)).not.toContain('youtube.com');
    t.clock.advance(1000);
    expect(await t.service.get(owner)).toEqual(first);
    t.clock.advance(ENFORCEMENT_REFRESH_MINUTES * 60_000);
    const next = await t.service.get(owner);
    expect(next.version).toBeGreaterThan(first.version);
    expect(await t.service.currentVersion(owner)).toBe(next.version);
    expect(t.wire.toEnforcementBrowser).toHaveBeenCalledTimes(2);
  });
  it('does not let concurrent computations overwrite a newer version (including equal clock instants)', async () => {
    const t = setup();
    const states = await Promise.all([t.service.refresh(owner), t.service.refresh(owner)]);
    expect(new Set(states.map((s) => s.version)).size).toBe(2);
    expect(await t.service.currentVersion(owner)).toBe(Math.max(...states.map((s) => s.version)));
    expect(t.reader.read.mock.calls.length).toBeGreaterThan(2);
  });
  it('relocks at override expiry; re-arms daily at local midnight even if the previous goal was met', async () => {
    const t = setup();
    const expiry = new Date(+at + 60000);
    t.input.settings.dailyAccountabilityEnabled = false;
    t.input.daily.targetMinutes = 30;
    t.input.daily.progressMinutes = 30;
    t.input.overrides = [
      { kind: 'EMERGENCY_UNLOCK', focusSessionId: null, startedAt: at, endsAt: expiry },
    ];
    const off = await t.service.refresh(owner);
    expect(off.web.mode).toBe('OFF');
    expect(t.queue.schedule).toHaveBeenLastCalledWith(owner, +expiry);
    t.clock.setNow(expiry);
    expect((await t.service.get(owner)).focusLock.active).toBe(true);
    t.input.session = null;
    expect((await t.service.refresh(owner)).dailyLock.active).toBe(false);
    expect(t.queue.schedule).toHaveBeenLastCalledWith(owner, +midnight);
    t.clock.setNow(midnight);
    t.input.daily = {
      progressMinutes: 0,
      targetMinutes: 30,
      nextMidnight: new Date(+midnight + 86400000),
    };
    expect((await t.service.get(owner)).dailyLock.active).toBe(true);
  });
});
