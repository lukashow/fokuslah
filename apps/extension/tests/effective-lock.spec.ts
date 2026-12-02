import { expect, it } from 'vitest';
import type { EnforcementState } from '@fokuslah/schemas';
import { projectSnapshot } from '../src/shared/snapshot';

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
    android: { active: false, allowedPackages: [], suppressNotifications: false },
  };
  const model = {
    state,
    domain: null,
    blocked: false,
    signedIn: true,
    registered: true,

    enforcementAvailable: true,
    connected: true,
    optedIn: false,
    nudgeAccountEnabled: false,
    session: null,
    remainingSeconds: null,
  };
  expect(
    projectSnapshot({ ...model, blocked: true, currentRedirect: true, remainingSeconds: 99 }),
  ).toMatchObject({
    active: true,
    unlockAvailable: true,
    strictMode: false,
    blockedDomain: null,
    remainingSeconds: null,
    progressMinutes: null,
  });
  expect(projectSnapshot(model)).toMatchObject({ active: true, dailyLock: true, focusLock: false });
  expect(projectSnapshot({ ...model, blocked: true })).toMatchObject({
    active: false,
    signedIn: false,
    blockedDomains: [],
    progressMinutes: null,
  });
});
