import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PREFERENCES,
  NotificationSettingsSchema,
  UserPreferencesSchema,
} from './preferences.schema';

describe('NotificationSettingsSchema', () => {
  it('rejects an unknown notification type key', () => {
    expect(() =>
      NotificationSettingsSchema.parse({
        soundId: 'chime-soft',
        volume: 70,
        types: { NOT_A_TYPE: { IN_APP: true } },
      }),
    ).toThrow();
  });

  it('rejects an unknown channel key', () => {
    expect(() =>
      NotificationSettingsSchema.parse({
        soundId: 'chime-soft',
        volume: 70,
        types: { GOAL_ACHIEVED: { PIGEON: true } },
      }),
    ).toThrow();
  });

  it('accepts a partial per-type channel map', () => {
    expect(
      NotificationSettingsSchema.parse({
        soundId: 'chime-soft',
        volume: 70,
        types: { GOAL_ACHIEVED: { IN_APP: true } },
      }).types.GOAL_ACHIEVED,
    ).toEqual({ IN_APP: true });
  });
});

describe('DEFAULT_PREFERENCES', () => {
  it('is a complete preferences document once consents are added', () => {
    expect(() =>
      UserPreferencesSchema.parse({
        ...DEFAULT_PREFERENCES,
        monitoringConsentAt: null,
        screenConsentAt: null,
      }),
    ).not.toThrow();
  });
});
