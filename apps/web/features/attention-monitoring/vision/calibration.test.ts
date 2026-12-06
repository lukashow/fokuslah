// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  CalibrationWizard,
  GAZE_ROUNDS,
  HOLD_MS,
  PHASE_GAP_MS,
  PRE_START_MS,
  STEP_GAP_MS,
  type FaceSample,
} from './calibration';

const sample = (yaw: number, pitch: number, x = 0.5, y = 0.5): FaceSample => ({
  yawDeg: yaw,
  pitchDeg: pitch,
  gaze: { x, y },
});

/** Feed a steady full hold for the current step; returns any emitted result. */
function hold(
  w: CalibrationWizard,
  s: FaceSample,
  from: number,
): ReturnType<CalibrationWizard['push']> {
  let result: ReturnType<CalibrationWizard['push']> = null;
  for (let t = from; t <= from + HOLD_MS; t += 100) {
    const out = w.push(s, t, true);
    if (out) result = out;
  }
  return result;
}

/** Gaze coordinates per dot step. */
const dot = (step: string) => ({
  x: step === 'TR' || step === 'BR' ? 0.9 : 0.1,
  y: step === 'TL' || step === 'TR' ? 0.2 : 0.8,
});

const stepStart = (from: number) => from + HOLD_MS + STEP_GAP_MS;

/** Run the full wizard with the given head samples. */
function run(headSamples: FaceSample[], startAt = 0): ReturnType<CalibrationWizard['push']> {
  const w = new CalibrationWizard();
  let result: ReturnType<CalibrationWizard['push']> = null;
  w.push(sample(0, 0), startAt, true);
  let at = startAt + PRE_START_MS;
  headSamples.forEach((s) => {
    const out = hold(w, s, at);
    if (out) result = out;
    at = stepStart(at);
  });
  // The head→gaze boundary uses the longer phase gap.
  at = at - STEP_GAP_MS + PHASE_GAP_MS;
  for (let i = 0; i < 4 * GAZE_ROUNDS && w.phase !== 'DONE'; i++) {
    const step = w.current();
    if (!step) break;
    const d = dot(step.step);
    const out = hold(w, sample(0, 0, d.x, d.y), at);
    if (out) result = out;
    at = stepStart(at);
  }
  return result;
}

describe('CalibrationWizard (attention-monitoring flow 2)', () => {
  it('waits 5 s before the first hold, then runs five head holds and one gaze pass', () => {
    const w = new CalibrationWizard();
    w.push(sample(0, 0), 0, true);
    expect(w.waiting(0)).toEqual({ kind: 'START', remainingMs: PRE_START_MS });
    expect(w.waiting(4_999)?.kind).toBe('START');
    // The pre-start buffer does not sample the hold.
    expect(w.progress(4_999)).toBe(0);
    for (let t = 5_000; t <= 7_000; t += 100) w.push(sample(0, 0), t, true);
    expect(w.current()).toEqual({ phase: 'HEAD', step: 'LEFT', round: 1 });
    expect(w.waiting(7_000)).toEqual({ kind: 'STEP', remainingMs: STEP_GAP_MS });
    hold(w, sample(-30, 0), stepStart(5_000));
    hold(w, sample(25, 0), stepStart(stepStart(5_000)));
    hold(w, sample(0, 15), stepStart(stepStart(stepStart(5_000))));
    hold(w, sample(0, -20), stepStart(stepStart(stepStart(stepStart(5_000)))));
    expect(w.phase).toBe('GAZE');
    expect(w.current()).toEqual({ phase: 'GAZE', step: 'TL', round: 1 });
    const lastHead = stepStart(stepStart(stepStart(stepStart(5_000))));
    expect(w.waiting(lastHead + HOLD_MS)?.kind).toBe('PHASE');
    const result = run([
      sample(0, 0),
      sample(-30, 2),
      sample(25, 3),
      sample(2, 15),
      sample(1, -20),
    ]);
    expect(result).not.toBeNull();
  });

  it('runs exactly one gaze pass', () => {
    const result = run([
      sample(0, 0),
      sample(-30, 0),
      sample(25, 0),
      sample(0, 15),
      sample(0, -20),
    ]);
    expect(result).not.toBeNull();
    expect(GAZE_ROUNDS).toBe(1);
  });

  it('produces head bounds from extremes with the forward baseline (§4)', () => {
    const r = run([
      sample(0, 0), // forward
      sample(-30, 2), // left
      sample(25, 3), // right
      sample(2, 15), // up
      sample(1, -20), // down
    ]);
    expect(r).not.toBeNull();
    expect(r?.headBounds.baseline).toEqual({ yaw: 0, pitch: 0 });
    expect(r?.headBounds.yawMin).toBeCloseTo(-30, 5);
    expect(r?.headBounds.yawMax).toBeCloseTo(25, 5);
    expect(r?.headBounds.pitchMin).toBeCloseTo(-20, 5);
    expect(r?.headBounds.pitchMax).toBeCloseTo(15, 5);
  });

  it('medians gaze per dot into a quadrilateral', () => {
    const r = run([sample(0, 0), sample(-30, 0), sample(25, 0), sample(0, 15), sample(0, -20)]);
    expect(r?.gazeBounds.TL).toEqual({ x: 0.1, y: 0.2 });
    expect(r?.gazeBounds.TR).toEqual({ x: 0.9, y: 0.2 });
    expect(r?.gazeBounds.BL).toEqual({ x: 0.1, y: 0.8 });
    expect(r?.gazeBounds.BR).toEqual({ x: 0.9, y: 0.8 });
  });

  it('a blink or lost face restarts only the current hold', () => {
    const w = new CalibrationWizard();
    w.push(sample(0, 0), 0, true);
    // Half a hold, then an unusable reading (blink/lost), then a full hold.
    for (let t = PRE_START_MS; t < PRE_START_MS + 1000; t += 100) w.push(sample(0, 0), t, true);
    w.push(sample(0, 0), PRE_START_MS + 1000, false);
    expect(w.progress(PRE_START_MS + 1000)).toBe(0);
    const result = hold(w, sample(0, 0), PRE_START_MS + 1100);
    expect(result).toBeNull();
    // FORWARD completed after the restart; LEFT is next.
    expect(w.current()).toEqual({ phase: 'HEAD', step: 'LEFT', round: 1 });
  });

  it('a hold shorter than 2 s never completes the step', () => {
    const w = new CalibrationWizard();
    w.push(sample(0, 0), 0, true);
    for (let t = PRE_START_MS; t < PRE_START_MS + 1900; t += 33) w.push(sample(0, 0), t, true);
    expect(w.current()?.step).toBe('FORWARD');
    // One more frame crosses the threshold.
    w.push(sample(0, 0), PRE_START_MS + 2000, true);
    expect(w.current()?.step).toBe('LEFT');
  });

  it('median damps outliers within a hold', () => {
    const r = run([sample(0, 0), sample(-30, 0), sample(25, 0), sample(0, 15), sample(0, -20)]);
    expect(r?.headBounds.yawMin).toBeCloseTo(-30, 5);
  });
});
