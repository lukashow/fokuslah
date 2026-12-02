import { type EnforcementState } from '@fokuslah/schemas';
import { describe, expect, it, vi } from 'vitest';
import { createPolicyLease } from '../src/shared/policy-lease';
import { memoryArea } from './fixtures/memory-store';
const lease = (version: number, until: number): EnforcementState => ({
  version,
  computedAt: new Date(0).toISOString(),
  validUntil: new Date(until).toISOString(),
  focusLock: { active: true },
  dailyLock: { active: false, progressMinutes: 0, targetMinutes: null },
  web: { mode: 'BLOCKLIST', blockedDomains: ['example.org'], allowedDomains: [] },
  android: { active: false, allowedPackages: [], suppressNotifications: false },
});
describe('dynamic rule lease across worker suspension', () => {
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
