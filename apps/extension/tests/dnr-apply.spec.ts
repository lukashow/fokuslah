import type { EnforcementState } from '@fokuslah/schemas';
import { describe, expect, it, vi } from 'vitest';
import { createEnforcementRules, type DnrPort } from '../src/shared/enforcement/apply';

const now = Date.UTC(2026, 0, 1);
const marker = '00000000-0000-4000-8000-000000000002';
const config = {
  webOrigin: 'https://app.fokuslah.test',
  apiOrigin: 'https://api.fokuslah.test',
  blockedPageUrl: 'moz-extension://uuid/blocked.html',
  uuid: () => marker,
};
const state: EnforcementState = {
  version: 3,
  computedAt: new Date(now).toISOString(),
  validUntil: new Date(now + 60000).toISOString(),
  web: { mode: 'BLOCKLIST', blockedDomains: ['youtube.com'], allowedDomains: [] },
  focusLock: { active: true },
  dailyLock: { active: false, progressMinutes: 0, targetMinutes: null },
  android: {
    active: false,
    blockedPackages: [],
    suppressNotifications: false,
    notificationSuppressionMode: 'BLOCKED_APPS',
  },
};
function setup() {
  let time = now;
  let rules: { id: number }[] = [{ id: 17 }];
  const dnr = {
    getDynamicRules: vi.fn(async () => structuredClone(rules)),
    updateDynamicRules: vi.fn(
      async ({ removeRuleIds, addRules }: Parameters<DnrPort['updateDynamicRules']>[0]) => {
        rules = [...rules.filter((r) => !removeRuleIds.includes(r.id)), ...addRules];
      },
    ),
  };
  const controller = (canDisclose?: (tab: number, url: string) => boolean) =>
    createEnforcementRules({ ...config, dnr, now: () => time, canDisclose });
  return {
    get rules() {
      return rules;
    },
    dnr,
    controller,
    advance: (n: number) => {
      time += n;
    },
  };
}
describe('lease reconciliation + independent redirect provenance', () => {
  it('diffs atomically incl. offline worker restart, ignores obsolete pushes and releases expired rules', async () => {
    const x = setup(),
      ctl = x.controller();
    await Promise.all([
      ctl.reconcile(state),
      ctl.reconcile({ ...state, version: 2, web: { ...state.web, mode: 'OFF' } }),
    ]);
    expect(x.rules).toHaveLength(3);
    await x.controller().reconcile(state);
    expect(x.dnr.updateDynamicRules).toHaveBeenCalledTimes(1);
    x.advance(60000);
    await ctl.reconcile(state);
    expect(x.rules).toEqual([{ id: 17 }]);
    await ctl.reconcile({
      ...state,
      version: 1,
      validUntil: new Date(now + 3600000).toISOString(),
    });
    expect(x.rules).toEqual([{ id: 17 }]);
  });
  it('fails open on browser update failure, reports it, and allows a later retry', async () => {
    const x = setup(),
      ctl = x.controller();
    await ctl.reconcile(state);
    x.dnr.updateDynamicRules.mockRejectedValueOnce(new Error('rules rejected'));
    const next = { ...state, version: 5, web: { ...state.web, blockedDomains: ['example.com'] } };
    await expect(ctl.reconcile(next)).rejects.toThrow('rules rejected');
    expect(x.rules).toEqual([{ id: 17 }]);
    await ctl.reconcile(next);
    expect(x.rules).toHaveLength(3);
  });
  it('never attributes a direct/reloaded public page or transfers cross-tab, stale or private attempts', async () => {
    const x = setup(),
      ctl = x.controller(() => true);
    await ctl.reconcile(state);
    const dest = config.blockedPageUrl + '?d=youtube.com#' + marker;
    const observed = (i: number) =>
      ctl.observeNavigation(i, 'https://m.youtube.com/private?token=sensitive', false);
    expect(ctl.consumeBlockedTarget(2, dest, false)).toBeNull();
    observed(1);
    expect(ctl.consumeBlockedTarget(2, dest, false)).toBeNull();
    ctl.observeNavigation(1, dest, false);
    expect(ctl.consumeBlockedTarget(1, dest, false)).toBe('youtube.com');
    expect(ctl.consumeBlockedTarget(1, dest, false)).toBeNull();
    observed(1);
    x.advance(3000);
    expect(ctl.consumeBlockedTarget(1, dest, false)).toBeNull();
    for (const unknown of [true, undefined]) {
      ctl.observeNavigation(1, 'https://youtube.com', unknown);
      expect(ctl.consumeBlockedTarget(1, dest, false)).toBeNull();
    }
    observed(1);
    expect(ctl.consumeBlockedTarget(1, dest.replace(marker, 'other'), false)).toBeNull();
    observed(1);
    ctl.observeNavigation(1, 'https://google.com', false);
    expect(ctl.consumeBlockedTarget(1, dest, false)).toBeNull();
    observed(1);
    await ctl.reconcile(null);
    expect(ctl.consumeBlockedTarget(1, dest, false)).toBeNull();
  });
  it('never discloses a sensitive, user-private or unknown page merely because DNR blocked it', async () => {
    const safe = 'https://youtube.com/class';
    for (const eligible of [
      undefined,
      (tabId: number, url: string) => tabId === 3 && url === safe,
    ]) {
      const x = setup(),
        ctl = x.controller(eligible);
      await ctl.reconcile(state);
      const dest = config.blockedPageUrl + '?d=youtube.com#' + marker;
      for (const candidate of [
        'https://youtube.com/login',
        'https://youtube.com/payment',
        'https://youtube.com/user-private',
        'https://youtube.com/unknown',
        safe,
      ]) {
        ctl.observeNavigation(3, candidate, false);
        expect(ctl.consumeBlockedTarget(3, dest, false)).toBe(
          eligible && candidate === safe ? 'youtube.com' : null,
        );
        expect(ctl.isBlockedPage(dest)).toBe(true);
      }
    }
  });
});
