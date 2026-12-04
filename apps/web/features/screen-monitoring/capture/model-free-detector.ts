import { createSamplingDetector } from './siglip-detector';

/** Evaluated using synthetic streams. No application release flag or runtime opt-in. */
export function createModelFreeDetector(
  capture: (signal: AbortSignal) => Promise<Blob | undefined>,
  open = () => new Worker(new URL('./model-free.worker.ts', import.meta.url), { type: 'module' }),
) {
  return createSamplingDetector(capture, open);
}

/** Privacy-reviewed and benchmark-verified 32-bit non-image detector (ADR 0031, CR-0021).
 * Extension-bound production sessions use this zero-model worker and fall back to
 * eligible heartbeat-only scheduling if the worker is unavailable. */
export function reviewedBoundDetector(): typeof createModelFreeDetector | undefined {
  return createModelFreeDetector;
}
