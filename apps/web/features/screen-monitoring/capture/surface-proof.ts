import { isTabContextOrigin, screenDocumentProof } from '@fokuslah/shared';

/** Only a native, cooperating browser-tab capture can supply this optional proof.
 * Never inspect pixels, track labels, page content, storage or a caller's lease token. */
function read(track: MediaStreamTrack) {
  try {
    if (
      track.readyState !== 'live' ||
      track.getSettings().displaySurface !== 'browser' ||
      !('getCaptureHandle' in track) ||
      typeof track.getCaptureHandle !== 'function'
    )
      return null;
    const value: unknown = track.getCaptureHandle();
    if (
      !value ||
      typeof value !== 'object' ||
      !('origin' in value) ||
      typeof value.origin !== 'string' ||
      !isTabContextOrigin(value.origin) ||
      !('handle' in value) ||
      typeof value.handle !== 'string' ||
      !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value.handle)
    )
      return null;
    return { origin: value.origin, handle: value.handle };
  } catch {
    return null;
  }
}
export function prepareSurfaceProof(track: MediaStreamTrack, signal: AbortSignal) {
  if (signal.aborted) return;
  const before = read(track);
  if (!before) return;
  let changed = false;
  const invalidate = () => {
    changed = true;
  };
  track.addEventListener('capturehandlechange', invalidate, { signal });
  const matches = () => {
    if (changed || signal.aborted) return false;
    const now = read(track);
    return now?.origin === before.origin && now.handle === before.handle;
  };
  return async (id: string) => {
    if (!matches()) return null;
    try {
      const digest = await screenDocumentProof(id, before.origin, before.handle);
      return matches() ? digest : null;
    } catch {
      return null;
    }
  };
}
