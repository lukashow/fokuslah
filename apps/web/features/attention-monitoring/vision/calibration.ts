/**
 * Pure webcam calibration state machine (attention-monitoring §3 flow 2,
 * monitoring.md §4). Spec flow: head first (forward baseline + 4 extremes,
 * 2 s hold each, medians → bounds), then gaze (4 dots TL/TR/BL/BR, 2 rounds
 * of 2 s each, medians → bounds quadrilateral). Holds advance only while a
 * face is present (and not blinking, for gaze); interruptions restart the
 * current hold, never the whole wizard.
 */

export type HeadStep = 'FORWARD' | 'LEFT' | 'RIGHT' | 'UP' | 'DOWN';
export type GazeStep = 'TL' | 'TR' | 'BL' | 'BR';
export type Phase = 'HEAD' | 'GAZE' | 'DONE';

export const HEAD_STEPS: HeadStep[] = ['FORWARD', 'LEFT', 'RIGHT', 'UP', 'DOWN'];
export const GAZE_ROUNDS = 2;
/** Hold time per position. Spec: 2 s (attention-monitoring §3 flow 2). */
export const HOLD_MS = 2000;

export type FaceSample = { yawDeg: number; pitchDeg: number; gaze: { x: number; y: number } };

export type CalibrationResult = {
  headBounds: {
    yawMin: number;
    yawMax: number;
    pitchMin: number;
    pitchMax: number;
    baseline: { yaw: number; pitch: number };
  };
  gazeBounds: { TL: { x: number; y: number }; TR: { x: number; y: number }; BL: { x: number; y: number }; BR: { x: number; y: number } };
};

function median(values: number[]): number {
  if (!values.length) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Rolling calibration wizard. `push(sample, at, usable)` feeds one reading;
 * `usable` is false when the face is absent or (gaze phase) blinking, which
 * pauses the hold. Times are host ms; monotonic ordering is the caller's job.
 */
export class CalibrationWizard {
  phase: Phase = 'HEAD';
  private headIndex = 0;
  private round = 1;
  private gazeIndex = 0;
  private holdStart: number | null = null;
  private readonly head: Record<HeadStep, FaceSample[]> = {
    FORWARD: [],
    LEFT: [],
    RIGHT: [],
    UP: [],
    DOWN: [],
  };
  private readonly gaze: Record<GazeStep, { x: number[]; y: number[] }> = {
    TL: { x: [], y: [] },
    TR: { x: [], y: [] },
    BL: { x: [], y: [] },
    BR: { x: [], y: [] },
  };

  /** Current step label for the UI; null when finished. */
  current(): { phase: Phase; step: HeadStep | GazeStep; round: number } | null {
    if (this.phase === 'DONE') return null;
    if (this.phase === 'HEAD')
      return { phase: 'HEAD', step: HEAD_STEPS[this.headIndex], round: 1 };
    return { phase: 'GAZE', step: (['TL', 'TR', 'BL', 'BR'] as GazeStep[])[this.gazeIndex], round: this.round };
  }

  /** Fraction [0,1] of the current hold that has elapsed. */
  progress(at: number): number {
    if (this.holdStart === null) return 0;
    return Math.max(0, Math.min(1, (at - this.holdStart) / HOLD_MS));
  }

  /** Advance one reading; returns the result when the wizard completes. */
  push(sample: FaceSample, at: number, usable: boolean): CalibrationResult | null {
    if (this.phase === 'DONE') return null;
    if (!usable) {
      // A pause restarts the current hold so partial holds never count.
      this.holdStart = null;
      return null;
    }
    this.holdStart ??= at;
    if (this.phase === 'HEAD') {
      const step = HEAD_STEPS[this.headIndex];
      this.head[step].push(sample);
      if (at - this.holdStart >= HOLD_MS) {
        this.holdStart = null;
        this.headIndex += 1;
        if (this.headIndex >= HEAD_STEPS.length) {
          this.phase = 'GAZE';
          this.headIndex = HEAD_STEPS.length - 1;
        }
      }
      return null;
    }
    const step = (['TL', 'TR', 'BL', 'BR'] as GazeStep[])[this.gazeIndex];
    this.gaze[step].x.push(sample.gaze.x);
    this.gaze[step].y.push(sample.gaze.y);
    if (at - this.holdStart >= HOLD_MS) {
      this.holdStart = null;
      this.gazeIndex += 1;
      if (this.gazeIndex >= 4) {
        this.gazeIndex = 0;
        this.round += 1;
        if (this.round > GAZE_ROUNDS) return this.finish();
      }
    }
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
    const gazeMed = (step: GazeStep) => ({
      x: median(this.gaze[step].x),
      y: median(this.gaze[step].y),
    });
    return {
      headBounds: {
        yawMin: Math.min(left.yaw, right.yaw),
        yawMax: Math.max(left.yaw, right.yaw),
        pitchMin: Math.min(down.pitch, up.pitch),
        pitchMax: Math.max(down.pitch, up.pitch),
        baseline: { yaw: forward.yaw, pitch: forward.pitch },
      },
      gazeBounds: {
        TL: gazeMed('TL'),
        TR: gazeMed('TR'),
        BL: gazeMed('BL'),
        BR: gazeMed('BR'),
      },
    };
  }
}
