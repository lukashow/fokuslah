// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCREEN_MAX_BYTES } from '@fokuslah/shared';
import { openScreenShare, ScreenNotShared } from './display-share';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function fixture() {
  class Track extends EventTarget {
    readyState = 'live';
    stop = vi.fn(() => {
      this.readyState = 'ended';
    });
    getSettings = () => ({ displaySurface: 'window' });
  }
  const track = new Track();
  const stream = {
    getVideoTracks: () => [track],
    getAudioTracks: () => [],
    getTracks: () => [track],
  };
  const picker = vi.fn(async () => stream);
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: picker } });
  const allowed = vi.fn(() => true),
    onEnded = vi.fn();
  const open = () => openScreenShare({ allowed, onEnded });
  return { track, stream, picker, allowed, onEnded, open };
}
function encoder(data: Blob) {
  const drawImage = vi.fn();
  const context = { drawImage } as unknown as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  const dimensions: number[][] = [];
  const encode = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    cb,
  ) {
    dimensions.push([this.width, this.height]);
    cb(data);
  });
  const bitmap = { width: 2048, height: 1080, close: vi.fn() };
  const grabFrame = vi.fn(async () => bitmap);
  vi.stubGlobal(
    'ImageCapture',
    class {
      grabFrame = grabFrame;
    },
  );
  return { dimensions, encode, drawImage, bitmap, grabFrame };
}
describe('transient display capture (FR-SCR-01/02, PRV-02/03/09)', () => {
  it('expires a hung grab in five seconds, disposes late pixels and permits a later capture', async () => {
    vi.useFakeTimers();
    const h = fixture();
    const share = await h.open();
    const a = encoder(new Blob(['jpeg'], { type: 'image/jpeg' }));
    const late = { ...a.bitmap, close: vi.fn() };
    let finish!: (value: typeof late) => void;
    a.grabFrame.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const failed = expect(share.capture(new AbortController().signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    await vi.advanceTimersByTimeAsync(5000);
    await failed;
    expect(share.isLive()).toBe(true);
    finish(late);
    await Promise.resolve();
    expect(late.close).toHaveBeenCalledTimes(1);
    await expect(share.capture(new AbortController().signal)).resolves.toMatchObject({
      type: 'image/jpeg',
    });
    share.stop();
  });
  it('requires host readiness before the picker, refuses a late permission grant, and never asks for audio', async () => {
    const h = fixture();
    h.allowed.mockReturnValue(false);
    await expect(h.open()).rejects.toMatchObject({ name: 'AbortError' });
    expect(h.picker).not.toHaveBeenCalled();
    h.allowed.mockReturnValueOnce(true).mockReturnValue(false);
    await expect(h.open()).rejects.toMatchObject({ name: 'AbortError' });
    expect(h.picker).toHaveBeenCalledWith({
      video: { frameRate: 1, displaySurface: 'monitor' },
      audio: false,
      selfBrowserSurface: 'exclude',
      surfaceSwitching: 'exclude',
    });
    expect(h.track.stop).toHaveBeenCalledTimes(1);
  });
  it.each(['AbortError', 'NotAllowedError'])(
    'handles picker %s neutrally and permits retry',
    async (name) => {
      const h = fixture();
      h.picker.mockRejectedValueOnce(new DOMException('Picker closed', name));
      await expect(h.open()).rejects.toBeInstanceOf(ScreenNotShared);
      expect(h.picker).toHaveBeenCalledTimes(1);
      (await h.open()).stop();
    },
  );
  it('does not hide actual device failures', async () => {
    const h = fixture();
    h.picker.mockRejectedValueOnce(new DOMException('Device unreadable', 'NotReadableError'));
    await expect(h.open()).rejects.toMatchObject({ name: 'NotReadableError' });
  });
  it('draws a fresh scaled frame for each request, encodes JPEG 0.6, clears canvas and closes the bitmap', async () => {
    const h = fixture();
    const share = await h.open();
    const a = encoder(new Blob(['jpeg'], { type: 'image/jpeg' }));
    const create = vi.spyOn(document, 'createElement');
    const frame = await share.capture(new AbortController().signal);
    expect(share.surface).toBe('window');
    expect(frame.type).toBe('image/jpeg');
    expect(a.dimensions).toEqual([[960, 506]]);
    expect(a.encode).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.6);
    const canvas = create.mock.results.find((r) => r.value instanceof HTMLCanvasElement)
      ?.value as HTMLCanvasElement;
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
    expect(a.bitmap.close).toHaveBeenCalledTimes(1);
    await share.capture(new AbortController().signal);
    expect(a.grabFrame).toHaveBeenCalledTimes(2);
    expect(a.bitmap.close).toHaveBeenCalledTimes(2);
    share.stop();
    share.stop();
    expect(h.track.stop).toHaveBeenCalledTimes(1);
    expect(h.onEnded).not.toHaveBeenCalled();
  });
  it('rejects oversized or wrong MIME encodings rather than sending or retaining them', async () => {
    const h = fixture();
    const share = await h.open();
    const a = encoder(new Blob([new Uint8Array(SCREEN_MAX_BYTES + 1)], { type: 'image/jpeg' }));
    await expect(share.capture(new AbortController().signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    a.encode.mockImplementationOnce((cb) => cb(new Blob(['png'], { type: 'image/png' })));
    await expect(share.capture(new AbortController().signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(a.bitmap.close).toHaveBeenCalledTimes(2);
    share.stop();
  });
  it('aborts a pending grab on browser Stop sharing; discards late bitmap and releases tracks once', async () => {
    const h = fixture();
    const share = await h.open();
    const a = encoder(new Blob(['jpeg'], { type: 'image/jpeg' }));
    let frame!: (b: typeof a.bitmap) => void;
    a.grabFrame.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          frame = resolve;
        }),
    );
    const pending = share.capture(new AbortController().signal);
    h.track.dispatchEvent(new Event('ended'));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    frame(a.bitmap);
    await Promise.resolve();
    expect(share.isLive()).toBe(false);
    expect(h.onEnded).toHaveBeenCalledTimes(1);
    expect(h.track.stop).toHaveBeenCalledTimes(1);
    expect(a.bitmap.close).toHaveBeenCalledTimes(1);
    expect(a.drawImage).not.toHaveBeenCalled();
  });
  it('falls back to a transient video element, detached and paused immediately after encoding', async () => {
    const h = fixture();
    const share = await h.open();
    const a = encoder(new Blob(['jpeg'], { type: 'image/jpeg' }));
    vi.stubGlobal('ImageCapture', undefined);
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(800);
    vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(600);
    vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(3);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    await share.capture(new AbortController().signal);
    const video = a.drawImage.mock.calls[0]![0] as HTMLVideoElement;
    expect(a.dimensions).toEqual([[800, 600]]);
    expect(video.srcObject).toBeNull();
    expect(pause).toHaveBeenCalled();
    share.stop();
  });
});
