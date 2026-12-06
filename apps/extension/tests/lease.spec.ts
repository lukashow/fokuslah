import { type EnforcementState } from '@fokuslah/schemas';
import { describe, expect, it, vi } from 'vitest';
import { createPolicyLease } from '../src/shared/policy-lease';
import { createEnforcementRules } from '../src/shared/enforcement/apply';
import { memoryArea } from './fixtures/memory-store';
const lease = (version: number, until: number): EnforcementState => ({
  version,
  computedAt: new Date(0).toISOString(),
  validUntil: new Date(until).toISOString(),
  focusLock: { active: true },
  dailyLock: { active: false, progressMinutes: 0, targetMinutes: null },
  web: { mode: 'BLOCKLIST', blockedDomains: ['example.org'], allowedDomains: [] },
  android: {
    active: false,
    blockedPackages: [],
    suppressNotifications: false,
    notificationSuppressionMode: 'BLOCKED_APPS',
  },
});
describe('dynamic rule lease across worker suspension', () => {
  it('regression: retries expired DNR cleanup offline until the browser removes its rules (AC-ENF-08)', async () => {
    let now = 0;
    const installed = new Map<number, { id: number }>([[7, { id: 7 }]]);
    const read = vi.fn(async () => [...installed.values()]);
    const engine = createEnforcementRules({
      now: () => now,
      webOrigin: 'https://example.test',
      apiOrigin: 'https://api.example.test',
      blockedPageUrl: 'moz-extension://fixture/blocked.html',
      dnr: {
        getDynamicRules: read,
        async updateDynamicRules({ removeRuleIds, addRules }) {
          removeRuleIds.forEach((id) => installed.delete(id));
          addRules.forEach((rule) => installed.set(rule.id, rule));
        },
      },
    });
    const machine = createPolicyLease(memoryArea(), engine.reconcile, () => now);
    await machine.apply('owner', 'device', lease(1, 100));
    expect(installed.size).toBeGreaterThan(1);
    now = 101;
    read.mockRejectedValueOnce(new Error('DNR unavailable'));
    await expect(machine.expire()).rejects.toThrow('DNR unavailable');
    expect(machine.current()).toBeNull();
    expect(installed.size).toBeGreaterThan(1);
    await machine.expire();
    expect([...installed.keys()]).toEqual([7]);
    read.mockClear();
    await machine.expire();
    expect(read).not.toHaveBeenCalled();
  });
  it('restores only same-owner live policy and expires without network', async () => {
    let now = 1000;
    const area = memoryArea(),
      dnr = vi.fn(async (_s: EnforcementState | null) => {});
    const first = createPolicyLease(area, dnr, () => now);
    expect(await first.apply('user-a', 'bound-device', lease(3, 5000))).toBe(true);
    expect(await first.apply('user-a', 'bound-device', lease(1, 10000))).toBe(false);
    const restart = createPolicyLease(area, dnr, () => now);
    await restart.restore('user-a');
    expect(restart.current()?.state.version).toBe(3);
    now = 5000;
    await restart.expire();
    expect(dnr).toHaveBeenLastCalledWith(null);
    expect(await restart.apply('user-a', 'bound-device', lease(2, 20000))).toBe(false);
    await restart.apply('user-a', 'bound-device', lease(4, 20000));
    const other = createPolicyLease(area, dnr, () => now);
    await other.restore('user-b');
    expect(other.current()).toBeNull();
    expect(dnr).toHaveBeenLastCalledWith(null);
  });
  it('a failing replacement cannot leave a superseded rule installed or a stale cache', async () => {
    const storage = memoryArea(),
      reconcile = vi.fn(async (_s: EnforcementState | null) => {});
    const machine = createPolicyLease(storage, reconcile, () => 0);
    await machine.apply('a', 'd', lease(1, 12));
    reconcile.mockRejectedValueOnce(new Error('rule limit'));
    await expect(machine.apply('a', 'd', lease(2, 20))).rejects.toThrow('rule limit');
    expect(machine.current()).toBeNull();
    expect(reconcile).toHaveBeenLastCalledWith(null);
    const restarted = createPolicyLease(storage, reconcile, () => 0);
    await restarted.restore('a');
    expect(restarted.current()).toBeNull();
  });
});
