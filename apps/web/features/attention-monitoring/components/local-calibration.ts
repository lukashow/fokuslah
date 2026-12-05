/** Local persistence of the calibration numbers (web-only M3-03 slice).
 *
 * The profile API (feature spec §6) lands in the server slice; until then the
 * completed calibration is stored in localStorage so /focus/prepare can offer
 * it. Calibration numbers only — never frames or landmarks (PRV-01). */
import type { CalibrationResult } from '../vision/calibration';

const KEY = 'fokuslah:webcam-calibration';

/** Stored calibration plus the moment it was saved (for the "last calibrated" label). */
export type LocalCalibration = CalibrationResult & { savedAt?: number };

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveLocalCalibration(result: CalibrationResult): void {
  try {
    storage()?.setItem(KEY, JSON.stringify({ ...result, savedAt: Date.now() }));
  } catch {
    // Private mode; the live calibration still works for this page.
  }
}

export function loadLocalCalibration(): LocalCalibration | null {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalCalibration;
    if (
      typeof parsed?.headBounds?.yawMin !== 'number' ||
      typeof parsed?.gazeBounds?.TL?.x !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocalCalibration(): void {
  try {
    storage()?.removeItem(KEY);
  } catch {
    // Ignore.
  }
}
