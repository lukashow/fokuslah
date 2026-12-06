/**
 * Pure webcam calibration state machine (attention-monitoring §3 flow 2,
 * monitoring.md §4). The wizard waits 5 s before it starts, then runs the head
 * phase only (forward baseline + 4 extremes, 2 s hold each, medians → bounds).
 * Consecutive points are separated by 0.5 s so the user can move without
 * dragging the previous reading into the next hold. Holds advance only while a
 * face is present; interruptions restart the current hold, never the whole
 * wizard.
 *
 * Gaze position is no longer collected, so there is no gaze phase or gaze
 * bounds in the result.
 */

export type HeadStep = 'FORWARD' | 'LEFT' | 'RIGHT' | 'UP' | 'DOWN';
export type Phase = 'HEAD' | 'DONE';
export type WaitingKind = 'START' | 'STEP';

export const HEAD_STEPS: HeadStep[] = ['FORWARD', 'LEFT', 'RIGHT', 'UP', 'DOWN'];
/** Hold time per position. */
export const HOLD_MS = 2000;
/** Buffer before the first point, matching the active-session preparation. */
export const PRE_START_MS = 5000;
/** Settle time between two points so the previous pose is not sampled twice. */
export const STEP_GAP_MS = 500;

export type FaceSample = { yawDeg: number; pitchDeg: number; gaze?: { x: number; y: number } };

export type CalibrationResult = {
  headBounds: {
    yawMin: number;
    yawMax: number;
    pitchMin: number;
    pitchMax: number;
    baseline: { yaw: number; pitch: number };
  };
};

function median(values: number[]): number {
  if (!values.length) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Rolling calibration wizard. `push(sample, at, usable)` feeds one reading;
 * `usable` is false when the face is absent, which pauses the hold. Times are
 * host ms; monotonic ordering is the caller's job.
 */
export class CalibrationWizard {
  phase: Phase = 'HEAD';
  private headIndex = 0;
  private holdStart: number | null = null;
  private waitUntil: number | null = null;
  private waitKind: WaitingKind | null = null;
  private started = false;
  private readonly head: Record<HeadStep, FaceSample[]> = {
    FORWARD: [],
    LEFT: [],
    RIGHT: [],
    UP: [],
    DOWN: [],
  };

  /** Current step label for the UI; null when finished. */
  current(): { phase: Phase; step: HeadStep; round: number } | null {
    if (this.phase === 'DONE') return null;
    return { phase: 'HEAD', step: HEAD_STEPS[this.headIndex], round: 1 };
  }

  /** Fraction [0,1] of the current hold that has elapsed. */
  progress(at: number): number {
    if (this.holdStart === null || this.waitUntil !== null) return 0;
    return Math.max(0, Math.min(1, (at - this.holdStart) / HOLD_MS));
  }

  /** The pending pre-start or inter-point buffer, if any. */
  waiting(at: number): { kind: WaitingKind; remainingMs: number } | null {
    if (this.waitUntil === null || this.waitKind === null) return null;
    const remainingMs = Math.max(0, this.waitUntil - at);
    return remainingMs > 0 ? { kind: this.waitKind, remainingMs } : null;
  }

  /** Advance one reading; returns the result when the wizard completes. */
  push(sample: FaceSample, at: number, usable: boolean): CalibrationResult | null {
    if (this.phase === 'DONE') return null;
    if (!this.started) {
      this.started = true;
      this.waitUntil = at + PRE_START_MS;
      this.waitKind = 'START';
    }
    if (this.waitUntil !== null) {
      if (at < this.waitUntil) return null;
      this.waitUntil = null;
      this.waitKind = null;
    }
    if (!usable) {
      this.holdStart = null;
      return null;
    }
    this.holdStart ??= at;
    const step = HEAD_STEPS[this.headIndex];
    this.head[step].push(sample);
    if (at - this.holdStart < HOLD_MS) return null;

    this.holdStart = null;
    this.headIndex += 1;
    if (this.headIndex >= HEAD_STEPS.length) return this.finish();
    this.waitUntil = at + STEP_GAP_MS;
    this.waitKind = 'STEP';
    return null;
  }

  private finish(): CalibrationResult {
    this.phase = 'DONE';
    const med = (step: HeadStep) => ({
      yaw: median(this.head[step].map((s) => s.yawDeg)),
      pitch: median(this.head[step].map((s) => s.pitchDeg)),
    });
    const forward = med('FORWARD');
    const left = med('LEFT');
    const right = med('RIGHT');
    const up = med('UP');
    const down = med('DOWN');
    return {
      headBounds: {
        yawMin: Math.min(left.yaw, right.yaw),
        yawMax: Math.max(left.yaw, right.yaw),
        pitchMin: Math.min(down.pitch, up.pitch),
        pitchMax: Math.max(down.pitch, up.pitch),
        baseline: { yaw: forward.yaw, pitch: forward.pitch },
      },
    };
  }
}
