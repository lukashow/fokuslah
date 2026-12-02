import { describe, expect, it } from 'vitest';
import {
  AmbienceSettingsSchema,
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

describe('AmbienceSettingsSchema', () => {
  it('stores only the 11-character YouTube id and rejects lookalike hosts', () => {
    const base = DEFAULT_PREFERENCES.ambience;
    expect(
      AmbienceSettingsSchema.parse({
        ...base,
        backgroundYoutubeUrl: 'https://youtu.be/dQw4w9WgXcQ?t=10',
      }).backgroundYoutubeUrl,
    ).toBe('dQw4w9WgXcQ');
    expect(() =>
      AmbienceSettingsSchema.parse({
        ...base,
        backgroundYoutubeUrl: 'https://evil.com/youtube.com/x',
      }),
    ).toThrow();
  });
});

describe('DEFAULT_PREFERENCES', () => {
  it('uses the eligible-time heartbeat and never opts in to browser nudges by default', () => {
    expect(DEFAULT_PREFERENCES.monitoringDefaults.screenHeartbeatSeconds).toBe(60);
    expect(DEFAULT_PREFERENCES.monitoringDefaults).not.toHaveProperty('screenCheckIntervalSeconds');
    expect(DEFAULT_PREFERENCES.browserNudgesEnabled).toBe(false);
  });

  it('is a complete preferences document once consents are added', () => {
    expect(() =>
      UserPreferencesSchema.parse({
        ...DEFAULT_PREFERENCES,
        monitoringConsentAt: null,
        screenConsentAt: null,
        browserEnrichmentConsentAt: null,
      }),
    ).not.toThrow();
  });
});
