import { describe, expect, it } from 'vitest';
import enforcementVectors from './__fixtures__/enforcement-vectors.json';
import {
  canTemporarilyUnlock,
  computeEnforcementState,
  DEFAULT_WEB_ENFORCEMENT_SETTINGS,
  isFreshEnforcementState,
  isWebNavigationBlocked,
  type EnforcementInput,
} from './enforcement';

const now = new Date('2026-12-01T15:58:00Z');
const midnight = new Date('2026-12-01T16:00:00Z');
const until = (minutes: number) => new Date(+now + minutes * 60000);
const session = { id: 'session-a', phase: 'FOCUS', runState: 'RUNNING' } as const;
const input: EnforcementInput = {
  version: 12,
  settings: {
    ...DEFAULT_WEB_ENFORCEMENT_SETTINGS,
    focusModeEnabled: true,
    dailyAccountabilityEnabled: true,
  },
  session,
  daily: { progressMinutes: 30, targetMinutes: 60, nextMidnight: midnight },
  targets: [
    { type: 'DOMAIN', value: 'games.test', blockInFocusMode: true, blockUntilDailyGoal: false },
    { type: 'DOMAIN', value: 'video.test', blockInFocusMode: false, blockUntilDailyGoal: true },
    { type: 'APP_NAME', value: 'not-a-domain', blockInFocusMode: true, blockUntilDailyGoal: true },
  ],
  allowedDomains: ['video.test', 'school.test'],
  overrides: [],
};
const state = (change: Partial<EnforcementInput> = {}) =>
  computeEnforcementState({ ...input, ...change }, now);
const webHit = (s: ReturnType<typeof state>, url: string, frame = true) =>
  isWebNavigationBlocked(s, now, new URL(url), frame, ['focus.test', 'api.focus.test']);

describe('AC-ENF-01/05/08: policy composition and leases', () => {
  it('CR-0048: defaults browser Focus Mode on without arming daily or Android', () => {
    expect(DEFAULT_WEB_ENFORCEMENT_SETTINGS).toEqual({
      focusModeEnabled: true,
      webStrategy: 'BLOCKLIST',
      dailyAccountabilityEnabled: false,
    });
    const active = state({ settings: DEFAULT_WEB_ENFORCEMENT_SETTINGS });
    expect(active.focusLock.active).toBe(true);
    expect(active.dailyLock.active).toBe(false);
    expect(active.android.active).toBe(false);
    expect(active.web.blockedDomains).toEqual(['games.test']);
    expect(state({ settings: DEFAULT_WEB_ENFORCEMENT_SETTINGS, session: null }).web.mode).toBe(
      'OFF',
    );
  });

  it('locks all active session phases and run states; no session or disabled focus releases only focus', () => {
    for (const phase of ['FOCUS', 'SHORT_BREAK', 'LONG_BREAK'] as const) {
      for (const runState of ['RUNNING', 'PAUSED', 'AUTO_PAUSED'] as const) {
        expect(state({ session: { ...session, phase, runState } }).focusLock.active).toBe(true);
      }
    }
    expect(state({ session: null }).web.blockedDomains).toEqual(['video.test']);
    expect(
      state({ settings: { ...DEFAULT_WEB_ENFORCEMENT_SETTINGS, focusModeEnabled: false } }).web
        .mode,
    ).toBe('OFF');
  });
  it('uses persisted progress and never arms daily without the owner goal', () => {
    for (const targetMinutes of [30, 15, null]) {
      const s = state({ daily: { ...input.daily, targetMinutes } });
      expect(s.dailyLock.active).toBe(false);
      expect(s.web.blockedDomains).toEqual(['games.test']);
      expect(s.validUntil).toBe(until(15).toISOString());
    }
    expect(state().web.blockedDomains).toEqual(['games.test', 'video.test']);
    expect(state({ session: null }).validUntil).toBe(midnight.toISOString());
  });
  it('daily block overrides an ordinary focus allow rule; first party/main-frame boundaries always win', () => {
    const s = state({ settings: { ...input.settings, webStrategy: 'ALLOWLIST' } });
    expect(s.web).toEqual({
      mode: 'ALLOWLIST',
      blockedDomains: ['video.test'],
      allowedDomains: ['school.test'],
    });
    expect(webHit(s, 'https://child.video.test/watch')).toBe(true);
    expect(webHit(s, 'https://child.school.test')).toBe(false);
    expect(webHit(s, 'https://notschool.test')).toBe(true);
    for (const uri of [
      'https://api.focus.test/v1',
      'https://focus.test',
      'chrome://settings',
      'moz-extension://id/a',
    ]) {
      expect(webHit(s, uri)).toBe(false);
    }
    expect(webHit(s, 'https://video.test', false)).toBe(false);
    expect(webHit(state(), 'https://examplegames.test')).toBe(false);
  });
  it('expires at earliest active limit, rejects old versions, never enforces an expired offline state', () => {
    const s = state();
    expect(s.validUntil).toBe(midnight.toISOString());
    expect(isFreshEnforcementState(s, new Date(+midnight - 1), 11)).toBe(true);
    expect(isFreshEnforcementState(s, now, 12)).toBe(false);
    expect(isFreshEnforcementState(s, now, 13)).toBe(false);
    expect(isFreshEnforcementState(s, midnight)).toBe(false);
    expect(isWebNavigationBlocked(s, midnight, new URL('https://games.test'), true, [])).toBe(
      false,
    );
  });
});

describe('AC-ENF-06/07: temporary and emergency overrides', () => {
  const temp = {
    kind: 'TEMPORARY_UNLOCK',
    focusSessionId: session.id,
    startedAt: now,
    endsAt: until(1),
  } as const;
  it('temporary applies only to the bound active break or a user pause, never waives daily', () => {
    expect(canTemporarilyUnlock(null)).toBe(false);
    for (const pauseReason of ['EXTENSION_DISCONNECTED', 'HOST_LOST', 'PHASE_BOUNDARY'] as const) {
      expect(canTemporarilyUnlock({ ...session, runState: 'PAUSED', pauseReason })).toBe(false);
    }
    expect(state({ overrides: [temp] }).focusLock.active).toBe(true);
    const paused = { ...session, runState: 'PAUSED', pauseReason: 'USER' } as const;
    expect(
      state({ session: paused, overrides: [{ ...temp, focusSessionId: 'other' }] }).focusLock
        .active,
    ).toBe(true);
    for (const eligible of [paused, { ...session, phase: 'LONG_BREAK' } as const]) {
      const s = state({ session: eligible, overrides: [temp] });
      expect(s.focusLock.active).toBe(false);
      expect(s.dailyLock.active).toBe(true);
      expect(s.validUntil).toBe(until(1).toISOString());
    }
  });
  it('emergency releases all locks, takes priority over temporary, and expires without grace', () => {
    const emergency = {
      kind: 'EMERGENCY_UNLOCK',
      focusSessionId: null,
      startedAt: now,
      endsAt: until(5),
    } as const;
    const s = state({
      session: { ...session, phase: 'SHORT_BREAK' },
      overrides: [temp, emergency],
    });
    expect(s.unlock?.kind).toBe(emergency.kind);
    expect(s.web.mode).toBe('OFF');
    expect(s.dailyLock.active).toBe(false);
    expect(state({ overrides: [{ ...emergency, endsAt: now }] }).focusLock.active).toBe(true);
    expect(state({ overrides: [{ ...emergency, startedAt: until(1) }] }).dailyLock.active).toBe(
      true,
    );
  });
});

it('AC-ENF-01: Android blocklist takes union of active focus/daily rules excluding system critical', () => {
  const android = {
    focusEnabled: true,
    dailyEnabled: true,
    suppressNotifications: true,
    systemCritical: ['dialer', 'home'],
    rules: [
      { packageName: 'dialer', blockDuringFocus: true, blockBeforeDailyGoal: true },
      { packageName: 'social', blockDuringFocus: true, blockBeforeDailyGoal: false },
      { packageName: 'game', blockDuringFocus: false, blockBeforeDailyGoal: true },
    ],
  };
  expect(state({ android }).android).toEqual({
    active: true,
    blockedPackages: ['game', 'social'],
    suppressNotifications: true,
    notificationSuppressionMode: 'BLOCKED_APPS',
  });
  expect(state({ android: { ...android, dailyEnabled: false } }).android.blockedPackages).toEqual([
    'social',
  ]);
  expect(state({ session: null, android }).android).toEqual({
    active: true,
    blockedPackages: ['game'],
    suppressNotifications: false,
    notificationSuppressionMode: 'BLOCKED_APPS',
  });
  expect(
    state({ android: { ...android, suppressNotifications: false } }).android.suppressNotifications,
  ).toBe(false);
  expect(
    state({ android: { ...android, notificationSuppressionMode: 'ALL_NON_EXEMPT' } }).android
      .notificationSuppressionMode,
  ).toBe('ALL_NON_EXEMPT');
  expect(state().android).toEqual({
    active: false,
    blockedPackages: [],
    suppressNotifications: false,
    notificationSuppressionMode: 'BLOCKED_APPS',
  });
});

it('activates Android focus and daily locks independently when browser blocking is disabled', () => {
  const android = {
    focusEnabled: true,
    dailyEnabled: false,
    suppressNotifications: true,
    systemCritical: ['dialer', 'home'],
    rules: [{ packageName: 'social', blockDuringFocus: true, blockBeforeDailyGoal: false }],
  };
  const focusOnly = state({
    settings: {
      ...DEFAULT_WEB_ENFORCEMENT_SETTINGS,
      focusModeEnabled: false,
      dailyAccountabilityEnabled: false,
    },
    android,
  });
  expect(focusOnly.web).toEqual({ mode: 'OFF', blockedDomains: [], allowedDomains: [] });
  expect(focusOnly.focusLock.active).toBe(true);
  expect(focusOnly.focusLock.sessionId).toBe(session.id);
  expect(focusOnly.dailyLock.active).toBe(false);
  expect(focusOnly.android).toEqual({
    active: true,
    blockedPackages: ['social'],
    suppressNotifications: true,
    notificationSuppressionMode: 'BLOCKED_APPS',
  });

  const dailyOnly = state({
    settings: {
      ...DEFAULT_WEB_ENFORCEMENT_SETTINGS,
      focusModeEnabled: false,
      dailyAccountabilityEnabled: false,
    },
    session: null,
    android: {
      ...android,
      focusEnabled: false,
      dailyEnabled: true,
      rules: [{ packageName: 'game', blockDuringFocus: false, blockBeforeDailyGoal: true }],
    },
  });
  expect(dailyOnly.web).toEqual({ mode: 'OFF', blockedDomains: [], allowedDomains: [] });
  expect(dailyOnly.focusLock.active).toBe(false);
  expect(dailyOnly.dailyLock.active).toBe(true);
  expect(dailyOnly.android).toEqual({
    active: true,
    blockedPackages: ['game'],
    suppressNotifications: false,
    notificationSuppressionMode: 'BLOCKED_APPS',
  });
});

describe('FR-AND-05 shared Android enforcement JSON vectors', () => {
  for (const vector of enforcementVectors.cases) {
    it(vector.name, () => {
      const nowDate = new Date(vector.nowIso);
      const nextMidnight = new Date(nowDate.getTime() + 6 * 3600_000);
      const computed = computeEnforcementState(
        {
          version: 1,
          settings: {
            focusModeEnabled: vector.focusActive,
            webStrategy: 'BLOCKLIST',
            dailyAccountabilityEnabled: vector.dailyActive,
          },
          session: vector.focusActive
            ? { id: 'session-vec', phase: 'FOCUS', runState: 'RUNNING' }
            : null,
          daily: {
            progressMinutes: 0,
            targetMinutes: vector.dailyActive ? 60 : null,
            nextMidnight,
          },
          targets: [],
          allowedDomains: [],
          overrides: [],
          android: {
            focusEnabled: vector.androidFocusEnabled,
            dailyEnabled: vector.androidDailyEnabled,
            suppressNotifications: vector.suppressNotifications,
            notificationSuppressionMode: vector.notificationSuppressionMode as
              'BLOCKED_APPS' | 'ALL_NON_EXEMPT',
            systemCritical: vector.systemCritical,
            rules: vector.rules,
          },
        },
        nowDate,
      );
      expect(computed.android).toEqual(vector.expected);
    });
  }
});
