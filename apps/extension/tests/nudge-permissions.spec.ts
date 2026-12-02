import { describe, expect, it, vi } from 'vitest';
import {
  disableNudge,
  enableNudge,
  nudgePermissions,
  nudgeGrantState,
  offerNudgeWithdrawal,
  removeNudgeGrants,
} from '../src/ui/nudge-preference';

describe('AC-ENF-11 optional nudge consent', () => {
  it('offers withdrawal of either remaining grant even without local or account consent', () => {
    for (const held of [['scripting'], ['webNavigation']]) {
      const status = nudgeGrantState(held);
      expect(status).toBe('partialGrant');
      expect(offerNudgeWithdrawal(status, false)).toBe(true);
    }
    expect(nudgeGrantState(['tabs', ...nudgePermissions])).toBe('granted');
    expect(offerNudgeWithdrawal(nudgeGrantState(['tabs']), false)).toBe(false);
  });
  it('withdraws exactly the remaining optional grant and reports a browser refusal', async () => {
    for (const name of nudgePermissions) {
      const remove = vi.fn(async () => true);
      await expect(removeNudgeGrants(async () => ['tabs', name], remove)).resolves.toBe(true);
      expect(remove).toHaveBeenCalledExactlyOnceWith([name]);
    }
    const p = ports();
    p.remove.mockResolvedValue(false);
    await expect(disableNudge(p)).resolves.toBe(false);
  });
  function ports() {
    return {
      request: vi.fn(async () => true),
      remove: vi.fn(async () => true),
      setPreference: vi.fn(async (_: boolean) => true),
    };
  }
  it('requests only the two optional permissions and saves an opt-in only after a grant', async () => {
    expect(nudgePermissions).toEqual(['scripting', 'webNavigation']);
    const p = ports();
    p.request.mockResolvedValue(false);
    expect(await enableNudge(p)).toBe(false);
    expect(p.setPreference).not.toHaveBeenCalled();
    p.request.mockResolvedValue(true);
    expect(await enableNudge(p)).toBe(true);
    expect(p.setPreference).toHaveBeenCalledWith(true);
  });
  it('releases optional access if saving the grant fails; disable revokes even on failure', async () => {
    const p = ports();
    p.setPreference.mockRejectedValue(new Error('offline'));
    await expect(enableNudge(p)).rejects.toThrow('offline');
    expect(p.remove).toHaveBeenCalledTimes(1);
    await expect(disableNudge(p)).rejects.toThrow('offline');
    expect(p.setPreference).toHaveBeenCalledWith(false);
    expect(p.remove).toHaveBeenCalledTimes(2);
  });
});
