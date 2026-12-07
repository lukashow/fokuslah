import { describe, expect, it } from 'vitest';
import { parseExtensionEnforcementState } from '../src/shared/policy-lease';

const base = {
  version: 99,
  computedAt: '2026-12-07T09:00:00.000Z',
  validUntil: '2026-12-07T09:30:00.000Z',
  focusLock: { active: true },
  dailyLock: { active: false, progressMinutes: 0, targetMinutes: null },
  web: { mode: 'BLOCKLIST', blockedDomains: ['youtube.com'], allowedDomains: [] },
};

describe('parseExtensionEnforcementState', () => {
  it('accepts legacy pre-blocklist android payloads as well as canonical and future fields', () => {
    const legacy = parseExtensionEnforcementState({
      ...base,
      android: { active: false, allowedPackages: [], suppressNotifications: false },
    });
    expect(legacy?.android).toEqual({
      active: false,
      blockedPackages: [],
      suppressNotifications: false,
      notificationSuppressionMode: 'BLOCKED_APPS',
    });

    const future = parseExtensionEnforcementState({
      ...base,
      android: {
        active: true,
        blockedPackages: ['com.instagram.android'],
        suppressNotifications: true,
        notificationSuppressionMode: 'ALL_NON_EXEMPT',
        someFutureAndroidField: 123,
      },
    });
    expect(future?.android).toEqual({
      active: true,
      blockedPackages: ['com.instagram.android'],
      suppressNotifications: true,
      notificationSuppressionMode: 'ALL_NON_EXEMPT',
    });
  });
});
