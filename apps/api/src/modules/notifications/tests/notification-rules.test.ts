import { DEFAULT_PREFERENCES, type UserPreferences } from '@fokuslah/schemas';
import { describe, expect, it } from 'vitest';
import { dedupeKeyFor, deepLinkFor, interpolate, resolveChannels } from '../notification-rules';

const settings =
  DEFAULT_PREFERENCES.notificationSettings as UserPreferences['notificationSettings'];

describe('resolveChannels', () => {
  it('never removes channels from a critical type', () => {
    const disabled = {
      ...settings,
      types: { ...settings.types, SESSION_HOST_LOST: { IN_APP: false, WEB_PUSH: false } },
    };
    expect(resolveChannels('SESSION_HOST_LOST', disabled as typeof settings)).toEqual([
      'IN_APP',
      'WEB_PUSH',
      'ANDROID_PUSH',
    ]);
    expect(resolveChannels('EMAIL_VERIFICATION', settings)).toEqual(['EMAIL']);
  });

  it('honors the user toggles for normal types (NR-05)', () => {
    const goalOff = {
      ...settings,
      types: { ...settings.types, GOAL_ACHIEVED: { IN_APP: true, WEB_PUSH: false } },
    };
    expect(resolveChannels('GOAL_ACHIEVED', goalOff as typeof settings)).toEqual([
      'IN_APP',
      'ANDROID_PUSH',
    ]);
    expect(resolveChannels('GOAL_ACHIEVED', settings)).toEqual([
      'IN_APP',
      'WEB_PUSH',
      'ANDROID_PUSH',
    ]);
  });

  it('restores the stored defaults for missing toggles (business/notifications.md §4)', () => {
    expect(resolveChannels('GOAL_ACHIEVED', { ...settings, types: {} })).toEqual([
      'IN_APP',
      'WEB_PUSH',
      'ANDROID_PUSH',
    ]);
    expect(
      resolveChannels('GOAL_ACHIEVED', {
        ...settings,
        types: { GOAL_ACHIEVED: { WEB_PUSH: false } },
      }),
    ).toEqual(['IN_APP', 'ANDROID_PUSH']);
  });
});

describe('interpolate', () => {
  it('fills every placeholder from params', () => {
    expect(
      interpolate('GOAL_ACHIEVED:{period}:{periodStart}', {
        period: 'DAILY',
        periodStart: '2026-12-01',
      }),
    ).toBe('GOAL_ACHIEVED:DAILY:2026-12-01');
    expect(interpolate('/notifications', {})).toBe('/notifications');
  });

  it('returns null when a placeholder has no value', () => {
    expect(interpolate('/verify-email?token={token}', {})).toBeNull();
    expect(interpolate('DEADLINE:{largeTaskId}:{daysBefore}', { largeTaskId: 'x' })).toBeNull();
  });
});

describe('dedupeKeyFor', () => {
  it('uses the catalog template and reports a missing param as no key', () => {
    expect(dedupeKeyFor('GOAL_ACHIEVED', { period: 'DAILY', periodStart: '2026-12-01' })).toBe(
      'GOAL_ACHIEVED:DAILY:2026-12-01',
    );
    expect(dedupeKeyFor('GOAL_ACHIEVED', {})).toBeNull();
    expect(dedupeKeyFor('EMAIL_VERIFICATION', {})).toBeNull();
  });
});

describe('deepLinkFor', () => {
  it('renders the catalog deep link, including token links', () => {
    expect(deepLinkFor('GOAL_ACHIEVED', {})).toBe('/analytics');
    expect(deepLinkFor('EMAIL_VERIFICATION', { token: 'abc' })).toBe('/verify-email?token=abc');
    expect(deepLinkFor('EMAIL_VERIFICATION', {})).toBeNull();
  });
});
