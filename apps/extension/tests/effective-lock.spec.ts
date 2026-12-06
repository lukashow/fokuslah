import { expect, it } from 'vitest';
import type { EnforcementState } from '@fokuslah/schemas';
import { blockedSnapshot } from '../src/shared/snapshot';

it('BR-ENF-07: temporary focus relief does not hide a still-active daily web lock', () => {
  const until = '2026-12-02T10:00:00.000Z';
  const state: EnforcementState = {
    computedAt: until,
    validUntil: until,
    version: 1,
    focusLock: { active: false },
    dailyLock: { active: true, progressMinutes: 3, targetMinutes: 60 },
    unlock: { kind: 'TEMPORARY_UNLOCK', endsAt: until },
    web: { mode: 'BLOCKLIST', blockedDomains: ['example.org'], allowedDomains: [] },
    android: {
      active: false,
      blockedPackages: [],
      suppressNotifications: false,
      notificationSuppressionMode: 'BLOCKED_APPS',
    },
  };
  const blocked = (domain: string | null, verified: boolean, registered = true) =>
    blockedSnapshot(state, domain, verified, registered, 99);
  expect(blocked(null, true)).toEqual({
    kind: 'BLOCKED_VIEW',
    active: true,
    unlockAvailable: true,
    blockedDomain: null,
    remainingSeconds: null,
  });
  expect(blocked(null, false)).toEqual({
    kind: 'BLOCKED_VIEW',
    active: false,
    unlockAvailable: false,
    blockedDomain: null,
    remainingSeconds: null,
  });
  expect(blocked('example.org', true, false)).toEqual({
    kind: 'BLOCKED_VIEW',
    active: true,
    unlockAvailable: false,
    blockedDomain: 'example.org',
    remainingSeconds: 99,
  });
});
