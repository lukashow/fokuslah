import { describe, expect, it } from 'vitest';
import { CreatePresetSchema, UpdatePresetSchema } from './preset.schema';
import { CreateMediaAssetSchema, UpdateMediaAssetSchema } from '../ambience/media-asset.schema';
import {
  CreateDistractionTargetSchema,
  UpdateDistractionTargetSchema,
  FromPresetSchema,
} from '../screen-monitoring/distraction-target.schema';
const preset = {
  kind: 'DISTRACTION_SITES',
  key: 'video-sites',
  nameKey: 'presets.video',
  items: ['https://www.youtube.com/watch?v=x'],
};
const media = {
  kind: 'BACKGROUND_VIDEO',
  source: 'YOUTUBE',
  title: 'Calm',
  url: 'https://youtu.be/dQw4w9WgXcQ',
  license: 'Licensed',
};
describe('catalog input contracts', () => {
  it('accepts exactly the PostgreSQL integer range for catalog sort order', () => {
    for (const [sortOrder, valid] of [
      [-2_147_483_649, false],
      [-2_147_483_648, true],
      [2_147_483_647, true],
      [2_147_483_648, false],
    ] as const) {
      expect(CreatePresetSchema.safeParse({ ...preset, sortOrder }).success).toBe(valid);
      expect(CreateMediaAssetSchema.safeParse({ ...media, sortOrder }).success).toBe(valid);
      expect(UpdatePresetSchema.safeParse({ sortOrder }).success).toBe(valid);
      expect(UpdateMediaAssetSchema.safeParse({ sortOrder }).success).toBe(valid);
    }
  });
  it('accepts domains and validates all preset items by kind, including the 500-item limit', () => {
    expect(CreatePresetSchema.safeParse(preset).success).toBe(true);
    for (const bad of [
      { key: 'A' },
      { kind: 'ANDROID_ALLOWED_APPS', items: ['App name'] },
      { kind: 'DISTRACTING_APPS', items: ['x'.repeat(61)] },
      { items: ['co.uk'] },
      { items: Array(501).fill('example.com') },
    ])
      expect(CreatePresetSchema.safeParse({ ...preset, ...bad }).success).toBe(false);
    expect(
      CreatePresetSchema.safeParse({
        ...preset,
        kind: 'ANDROID_ALLOWED_APPS',
        items: ['com.example.reader'],
      }).success,
    ).toBe(true);
  });
  it('rejects empty or immutable preset and media patches', () => {
    for (const patch of [{}, { key: 'new-key' }, { kind: 'ALLOWLIST_SITES' }])
      expect(UpdatePresetSchema.safeParse(patch).success).toBe(false);
    for (const patch of [{}, { url: '/media/test' }, { source: 'STATIC' }])
      expect(UpdateMediaAssetSchema.safeParse(patch).success).toBe(false);
    expect(UpdatePresetSchema.safeParse({ sortOrder: 0, isActive: false }).success).toBe(true);
  });
  it('rejects foreign media hosts and YouTube sources for non-background video', () => {
    expect(CreateMediaAssetSchema.safeParse(media).success).toBe(true);
    expect(
      CreateMediaAssetSchema.safeParse({ ...media, url: 'https://example.com/video' }).success,
    ).toBe(false);
    expect(CreateMediaAssetSchema.safeParse({ ...media, kind: 'MUSIC' }).success).toBe(false);
    expect(UpdateMediaAssetSchema.safeParse({ license: 'CC0', attribution: null }).success).toBe(
      true,
    );
  });
  it('rejects forged ownership, missing categories and empty or immutable target edits', () => {
    const target = { type: 'APP_NAME', value: ' Steam ', category: 'GAMING' };
    expect(CreateDistractionTargetSchema.parse(target).value).toBe('Steam');
    for (const bad of [
      { userId: 'owner' },
      { category: undefined },
      { value: 'x'.repeat(61) },
      { type: 'DOMAIN', value: 'localhost' },
    ])
      expect(CreateDistractionTargetSchema.safeParse({ ...target, ...bad }).success).toBe(false);
    expect(UpdateDistractionTargetSchema.safeParse({}).success).toBe(false);
    expect(UpdateDistractionTargetSchema.safeParse({ value: 'other' }).success).toBe(false);
    expect(UpdateDistractionTargetSchema.safeParse({ blockInFocusMode: false }).success).toBe(true);
    expect(FromPresetSchema.safeParse({ presetId: 'wrong' }).success).toBe(false);
  });
});
