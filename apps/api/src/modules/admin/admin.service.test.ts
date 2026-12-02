import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../common/clock/clock';
import { AdminService } from './admin.service';
import type { AdminPresetsRepository } from './admin-presets.repository';
import type { AdminMediaRepository } from './admin-media.repository';
import { MediaManifest } from './media-manifest';

function catalog(enforcement = false) {
  const presets = { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() };
  const media = { list: vi.fn(), create: vi.fn(), update: vi.fn() };
  const clock = new FakeClock();
  return {
    presets,
    media,
    clock,
    service: new AdminService(
      presets as unknown as AdminPresetsRepository,
      media as unknown as AdminMediaRepository,
      new MediaManifest(),
      clock,
      { FEATURE_ENFORCEMENT: enforcement },
    ),
  };
}
const actor = randomUUID();
describe('admin catalog policy', () => {
  it('normalizes domain presets on insert; desktop applications retain their display names', () => {
    const { service, presets } = catalog();
    const fields = { key: 'demo', nameKey: 'presets.demo' };
    service.createPreset(actor, {
      ...fields,
      kind: 'DISTRACTION_SITES',
      items: ['https://YouTube.com/', 'm.youtube.com'],
    });
    expect(presets.create).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ items: ['youtube.com'] }),
    );
    service.createPreset(actor, { ...fields, kind: 'DISTRACTING_APPS', items: ['Game Client'] });
    expect(presets.create).toHaveBeenLastCalledWith(
      actor,
      expect.objectContaining({ items: ['Game Client'] }),
    );
  });

  it('applies the Android gate before querying or persisting; permits only valid packages with flag on', () => {
    const { service, presets } = catalog();
    const input = {
      key: 'demo',
      nameKey: 'test',
      kind: 'ANDROID_ALLOWED_APPS',
      items: ['com.android.settings'],
    } as const;
    expect(() => service.listPresets(input.kind)).toThrow();
    expect(() => service.createPreset(actor, { ...input, items: [...input.items] })).toThrow();
    expect(presets.list).not.toHaveBeenCalled();
    expect(presets.create).not.toHaveBeenCalled();
    const enabled = catalog(true);
    enabled.service.createPreset(actor, { ...input, items: [...input.items] });
    expect(enabled.presets.create).toHaveBeenCalledOnce();
    expect(() =>
      enabled.service.createPreset(actor, { ...input, items: ['not-a-package'] }),
    ).toThrow();
    expect(enabled.presets.create).toHaveBeenCalledOnce();
  });

  it('fails closed on external, traversal, unknown and self-referencing static catalog paths', () => {
    const { service, media } = catalog();
    const input = {
      kind: 'BACKGROUND_IMAGE',
      source: 'STATIC',
      title: 'Test',
      license: 'CC0',
    } as const;
    for (const url of [
      'https://example.test/image.jpg',
      '/media/%2e%2e/ignore',
      '/media/missing',
      '/media/manifest.json',
    ])
      expect(() => service.createMedia(actor, { ...input, url })).toThrow();
    expect(media.create).not.toHaveBeenCalled();
    const url = '/media/backgrounds/quiet-horizon.svg';
    service.createMedia(actor, { ...input, url });
    expect(media.create).toHaveBeenCalledWith(actor, { ...input, url, sortOrder: 0 });
  });

  it('stores an allowed video id only and passes metadata edits with the injected clock', () => {
    const { service, media, clock } = catalog();
    const input = {
      kind: 'BACKGROUND_VIDEO',
      source: 'YOUTUBE',
      title: 'Test',
      license: 'CC0',
    } as const;
    service.createMedia(actor, { ...input, url: 'https://www.youtube.com/watch?v=abcdefghijk' });
    expect(media.create).toHaveBeenCalledWith(actor, {
      ...input,
      url: 'abcdefghijk',
      sortOrder: 0,
    });
    const id = randomUUID();
    service.updateMedia(actor, id, { isActive: false });
    expect(media.update).toHaveBeenCalledWith(actor, id, { isActive: false }, clock.now());
  });
});
