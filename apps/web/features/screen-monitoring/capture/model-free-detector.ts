import { createSamplingDetector } from './siglip-detector';

/** Evaluated using synthetic streams. No application release flag or runtime opt-in. */
export function createModelFreeDetector(
  capture: (signal: AbortSignal) => Promise<Blob | undefined>,
  open = () => new Worker(new URL('./model-free.worker.ts', import.meta.url), { type: 'module' }),
) {
  return createSamplingDetector(capture, open);
}

/** Only change through the separate privacy/quality release review. A query, storage key or
 * environment variable cannot unlock sampling. Synthetic tests instantiate the factory directly. */
export function reviewedBoundDetector(): typeof createModelFreeDetector | undefined {
  return undefined;
}
