import { createHash, webcrypto } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareSurfaceProof } from './surface-proof';
const id = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
function fixture() {
  class Track extends EventTarget {
    readyState = 'live';
    surface = 'browser';
    value = { origin: 'https://github.com', handle: id };
    getSettings = () => ({ displaySurface: this.surface });
    getCaptureHandle = vi.fn(() => this.value);
  }
  const track = new Track(),
    signal = new AbortController();
  return {
    track,
    signal,
    prepare: () => prepareSurfaceProof(track as unknown as MediaStreamTrack, signal.signal),
  };
}
describe('AC-SCR-15: one frame’s optional browser surface proof', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('returns just a request-salted digest for the unchanged audited track', async () => {
    vi.stubGlobal('crypto', webcrypto);
    const f = fixture(),
      read = f.prepare();
    expect(await read?.(other)).toBe(
      createHash('sha256')
        .update(other + '\nhttps://github.com\n' + id)
        .digest('hex'),
    );
    f.signal.abort();
    expect(await read?.(other)).toBeNull();
  });
  it('omits context on native surfaces, unaudited origins, or arbitrary handles', () => {
    const f = fixture();
    f.track.surface = 'monitor';
    expect(f.prepare()).toBeUndefined();
    expect(f.track.getCaptureHandle).not.toHaveBeenCalled();
    f.track.surface = 'browser';
    f.track.value = { origin: 'https://github.com.attacker.example', handle: id };
    expect(f.prepare()).toBeUndefined();
    f.track.value = { origin: 'https://github.com', handle: 'document title or secret' };
    expect(f.prepare()).toBeUndefined();
  });
  it('detects source switching, even when the same handle is subsequently restored', async () => {
    const f = fixture(),
      read = f.prepare();
    expect(read).toBeTypeOf('function');
    f.track.value.handle = other;
    expect(await read?.(id)).toBeNull();
    f.track.dispatchEvent(new Event('capturehandlechange'));
    f.track.value.handle = id;
    expect(await read?.(id)).toBeNull();
    f.signal.abort();
    expect(f.prepare()).toBeUndefined();
  });
});
