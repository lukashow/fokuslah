import { beforeEach, expect, it } from 'vitest';
import { DEFAULT_BACKGROUND_SETTINGS, useAmbienceStore } from './ambience';

beforeEach(() => {
  useAmbienceStore.setState({
    backgroundScene: 'NONE',
    backgroundSettings: DEFAULT_BACKGROUND_SETTINGS,
  });
});

it('merges partial background adjustments', () => {
  useAmbienceStore.getState().setBackgroundSettings({ brightness: 120, blur: 6 });
  expect(useAmbienceStore.getState().backgroundSettings).toEqual({
    ...DEFAULT_BACKGROUND_SETTINGS,
    brightness: 120,
    blur: 6,
  });
});

it('syncs the canyon scene and its adjustments from preferences', () => {
  useAmbienceStore.getState().syncPreferences({
    musicAssetId: null,
    backgroundAssetId: null,
    youtubeVideoId: null,
    backgroundScene: 'CANYON',
    backgroundSettings: { ...DEFAULT_BACKGROUND_SETTINGS, temperature: -40 },
    volume: 50,
    streamVolume: 50,
  });
  expect(useAmbienceStore.getState().backgroundScene).toBe('CANYON');
  expect(useAmbienceStore.getState().backgroundSettings.temperature).toBe(-40);
});
