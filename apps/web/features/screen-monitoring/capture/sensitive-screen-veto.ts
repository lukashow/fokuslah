/** Worker-only projection boundary. No image vector, score or matched category goes to the host. */
export type SensitiveScreenDecision = 'CLEAR' | 'SENSITIVE' | 'UNAVAILABLE';
export interface SensitiveScreenVeto {
  inspect(image: Blob, signal: AbortSignal): Promise<SensitiveScreenDecision>;
}

/** A stalled worker must neither authorize this candidate nor hold the host's single-flight slot. */
export async function inspectUntil(
  inspect: SensitiveScreenVeto['inspect'],
  image: Blob,
  scope: AbortSignal,
  timeoutMs: number,
): Promise<SensitiveScreenDecision> {
  if (scope.aborted || !Number.isFinite(timeoutMs) || timeoutMs <= 0) return 'UNAVAILABLE';
  const job = new AbortController();
  let finish: () => void = () => undefined;
  const stopped = new Promise<'UNAVAILABLE'>((resolve) => {
    finish = () => {
      job.abort();
      resolve('UNAVAILABLE');
    };
  });
  scope.addEventListener('abort', finish, { once: true });
  const deadline = setTimeout(finish, timeoutMs);
  try {
    return await Promise.race([stopped, inspect(image, job.signal)]);
  } catch {
    return 'UNAVAILABLE';
  } finally {
    clearTimeout(deadline);
    scope.removeEventListener('abort', finish);
    job.abort();
  }
}
const sensitiveClasses = ['banking', 'login', 'password', 'card', 'otp'] as const;

/** Offline staging must verify checkpoint digests, paired reference outputs and calibration.
 * This module has no default threshold, downloader, or bundled production vectors. */
export interface VerifiedProjectionBundle {
  space: string;
  dimension: number;
  threshold: number;
  text: Readonly<Record<(typeof sensitiveClasses)[number], Float32Array>>;
}

export function inspectProjection(
  image: Float32Array,
  imageSpace: string,
  bundle: VerifiedProjectionBundle | undefined,
): SensitiveScreenDecision {
  if (
    !bundle ||
    !imageSpace ||
    imageSpace !== bundle.space ||
    !Number.isInteger(bundle.dimension) ||
    !image.length ||
    image.length !== bundle.dimension ||
    !Number.isFinite(bundle.threshold) ||
    Math.abs(bundle.threshold) > 1
  )
    return 'UNAVAILABLE';
  let sensitive = false;
  for (const label of sensitiveClasses) {
    const text = bundle.text[label];
    if (!(text instanceof Float32Array) || text.length !== image.length) return 'UNAVAILABLE';
    let dot = 0,
      a = 0,
      b = 0;
    for (let i = 0; i < image.length; i++) {
      const x = image[i],
        y = text[i];
      if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y))
        return 'UNAVAILABLE';
      dot += x * y;
      a += x * x;
      b += y * y;
    }
    if (!a || !b) return 'UNAVAILABLE';
    if (dot / Math.sqrt(a * b) >= bundle.threshold) sensitive = true;
  }
  return sensitive ? 'SENSITIVE' : 'CLEAR';
}
