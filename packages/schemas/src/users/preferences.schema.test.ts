import { describe, expect, it } from 'vitest';
import {
  AmbienceSettingsSchema,
  DEFAULT_PREFERENCES,
  NotificationSettingsSchema,
  UpdateUserPreferencesSchema,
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
  it('accepts supported YouTube links and rejects lookalike hosts', () => {
    const base = DEFAULT_PREFERENCES.ambience;
    expect(
      AmbienceSettingsSchema.safeParse({
        ...base,
        backgroundYoutubeUrl: 'https://youtu.be/dQw4w9WgXcQ?t=10',
      }).success,
    ).toBe(true);
    expect(() =>
      AmbienceSettingsSchema.parse({
        ...base,
        backgroundYoutubeUrl: 'https://evil.com/youtube.com/x',
      }),
    ).toThrow();
  });

  it('starts on no background with the account default YouTube link saved', () => {
    const ambience = DEFAULT_PREFERENCES.ambience;
    expect(ambience.backgroundScene).toBe('NONE');
    expect(ambience.backgroundYoutubeUrl).toBe('zhDwjnYZiCo');
    expect(ambience.backgroundSettings).toEqual({
      brightness: 100,
      contrast: 100,
      saturation: 100,
      temperature: 0,
      blur: 0,
    });
  });
});

describe('UpdateUserPreferencesSchema', () => {
  it('accepts a partial background adjustment patch', () => {
    const parsed = UpdateUserPreferencesSchema.parse({
      ambience: { backgroundSettings: { brightness: 120 } },
    });
    expect(parsed.ambience?.backgroundSettings).toEqual({ brightness: 120 });
  });

  it('rejects an out-of-range background adjustment', () => {
    expect(() =>
      UpdateUserPreferencesSchema.parse({ ambience: { backgroundSettings: { blur: 99 } } }),
    ).toThrow();
  });
});

describe('DEFAULT_PREFERENCES', () => {
  it('uses the eligible-time heartbeat and never opts in to browser nudges by default', () => {
    expect(DEFAULT_PREFERENCES.monitoringDefaults.screenHeartbeatSeconds).toBe(30);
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
