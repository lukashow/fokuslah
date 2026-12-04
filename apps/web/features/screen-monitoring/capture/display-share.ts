import { SCREEN_JPEG_QUALITY, SCREEN_MAX_BYTES, SCREEN_MAX_EDGE_PX } from '@fokuslah/shared';
import type { ScreenShare } from './types';
import { prepareSurfaceProof } from './surface-proof';

/** Only a rejection from the native acquisition call may become this neutral UI outcome. */
export class ScreenNotShared extends Error {}

const stopped = () => new DOMException('Screen sampling stopped', 'AbortError');
const CAPTURE_DEADLINE_MS = 5000;
function pending<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(stopped());
  return new Promise((resolve, reject) => {
    const abort = () => {
      signal.removeEventListener('abort', abort);
      reject(stopped());
    };
    signal.addEventListener('abort', abort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
function jpeg(
  canvas: HTMLCanvasElement,
  image: CanvasImageSource,
  w: number,
  h: number,
): Promise<Blob> {
  if (!w || !h) throw stopped();
  const scale = Math.min(1, SCREEN_MAX_EDGE_PX / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw stopped();
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob && blob.type === 'image/jpeg' && blob.size > 0 && blob.size <= SCREEN_MAX_BYTES
          ? resolve(blob)
          : reject(stopped()),
      'image/jpeg',
      SCREEN_JPEG_QUALITY,
    ),
  );
}
function supportsGrab(value: unknown): value is { grabFrame: () => Promise<ImageBitmap> } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'grabFrame' in value &&
    typeof value.grabFrame === 'function'
  );
}
async function grab(
  stream: MediaStream,
  track: MediaStreamTrack,
  signal: AbortSignal,
): Promise<Blob> {
  if (signal.aborted || track.readyState !== 'live') throw stopped();
  const canvas = document.createElement('canvas');
  let bitmap: ImageBitmap | undefined;
  let video: HTMLVideoElement | undefined;
  try {
    let grabber: unknown;
    if (typeof ImageCapture === 'function') {
      try {
        grabber = new ImageCapture(track);
      } catch {
        /* Some browsers do not support display tracks here. */
      }
    }
    if (supportsGrab(grabber)) {
      try {
        const frame = grabber.grabFrame().then((b) => {
          if (signal.aborted) {
            b.close();
            throw stopped();
          }
          // Ownership transfers before resolving the promise, even if abort wins
          // the microtask race between grabFrame() and the continuation below.
          bitmap = b;
          return b;
        });
        bitmap = await pending(frame, signal);
      } catch {
        // NotSupportedError from a display track may use the video fallback, never after revocation.
        if (signal.aborted || track.readyState !== 'live') throw stopped();
      }
      if (signal.aborted) throw stopped();
      if (bitmap) return await pending(jpeg(canvas, bitmap, bitmap.width, bitmap.height), signal);
    }
    const v = document.createElement('video');
    video = v;
    v.muted = true;
    v.playsInline = true;
    v.srcObject = stream;
    await pending(v.play(), signal);
    if (!v.videoWidth || v.readyState < 2) {
      await pending(
        new Promise<void>((resolve, reject) => {
          v.onloadeddata = () => resolve();
          v.onerror = () => reject(stopped());
        }),
        signal,
      );
    }
    if (signal.aborted || track.readyState !== 'live') throw stopped();
    return await pending(jpeg(canvas, v, v.videoWidth, v.videoHeight), signal);
  } finally {
    bitmap?.close();
    if (video) {
      video.onloadeddata = null;
      video.onerror = null;
      video.pause();
      video.srcObject = null;
    }
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Must be invoked from a user gesture. Permission/consent are checked both sides of the picker;
 * a late picker result after host handoff or disposal is released rather than installed.
 */
export async function openScreenShare({
  allowed,
  onEnded,
}: {
  allowed: () => boolean;
  onEnded: () => void;
}): Promise<ScreenShare> {
  if (!allowed()) throw stopped();
  const options = {
    video: { frameRate: 1, displaySurface: 'monitor' },
    audio: false,
    selfBrowserSurface: 'exclude',
    surfaceSwitching: 'exclude',
  } as const;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia(options);
  } catch (error) {
    if (error instanceof DOMException && ['AbortError', 'NotAllowedError'].includes(error.name))
      throw new ScreenNotShared();
    throw error;
  }
  const tracks = stream.getVideoTracks(),
    track = tracks[0];
  const release = () => stream.getTracks().forEach((t) => t.stop());
  let surface: string | undefined;
  try {
    if (
      !allowed() ||
      tracks.length !== 1 ||
      !track ||
      track.readyState !== 'live' ||
      stream.getAudioTracks().length
    )
      throw stopped();
    surface = track.getSettings().displaySurface;
  } catch {
    release();
    throw stopped();
  }
  const lifetime = new AbortController();
  const isLive = () => !lifetime.signal.aborted && track.readyState === 'live';
  const stop = () => {
    if (lifetime.signal.aborted) return;
    lifetime.abort();
    track.removeEventListener('ended', ended);
    release();
  };
  const ended = () => {
    stop();
    onEnded();
  };
  track.addEventListener('ended', ended, { once: true });
  return {
    surface,
    isLive,
    stop,
    prepareProof: (signal) => (isLive() ? prepareSurfaceProof(track, signal) : undefined),
    capture: async (signal) => {
      if (!isLive() || signal.aborted) throw stopped();
      const attempt = new AbortController();
      const abort = () => attempt.abort();
      const timeout = setTimeout(abort, CAPTURE_DEADLINE_MS);
      signal.addEventListener('abort', abort, { once: true });
      lifetime.signal.addEventListener('abort', abort, { once: true });
      try {
        return await grab(stream, track, attempt.signal);
      } finally {
        clearTimeout(timeout);
        attempt.abort();
        signal.removeEventListener('abort', abort);
        lifetime.signal.removeEventListener('abort', abort);
      }
    },
  };
}
