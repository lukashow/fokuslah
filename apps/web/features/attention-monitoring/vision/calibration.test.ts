// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CalibrationWizard, GAZE_ROUNDS, HOLD_MS, type FaceSample } from './calibration';

const sample = (yaw: number, pitch: number, x = 0.5, y = 0.5): FaceSample => ({
  yawDeg: yaw,
  pitchDeg: pitch,
  gaze: { x, y },
});

/** Feed a steady full hold for the current step; returns any emitted result. */
function hold(w: CalibrationWizard, s: FaceSample, from: number): ReturnType<CalibrationWizard['push']> {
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

/** Run the full wizard with the given head samples and gaze dots. */
function run(
  headSamples: FaceSample[],
  startAt = 0,
): ReturnType<CalibrationWizard['push']> {
  const w = new CalibrationWizard();
  let result: ReturnType<CalibrationWizard['push']> = null;
  headSamples.forEach((s, i) => {
    const out = hold(w, s, startAt + i * (HOLD_MS + 100));
    if (out) result = out;
  });
  let at = startAt + headSamples.length * (HOLD_MS + 100);
  for (let i = 0; i < 4 * GAZE_ROUNDS && w.phase !== 'DONE'; i++) {
    const step = w.current();
    if (!step) break;
    const d = dot(step.step);
    const out = hold(w, sample(0, 0, d.x, d.y), at);
    if (out) result = out;
    at += HOLD_MS + 100;
  }
  return result;
}

describe('CalibrationWizard (attention-monitoring flow 2)', () => {
  it('runs five head holds then two gaze rounds, then finishes', () => {
    const w = new CalibrationWizard();
    hold(w, sample(0, 0), 0);
    expect(w.current()).toEqual({ phase: 'HEAD', step: 'LEFT', round: 1 });
    hold(w, sample(-30, 0), 2100);
    hold(w, sample(25, 0), 4200);
    hold(w, sample(0, 15), 6300);
    hold(w, sample(0, -20), 8400);
    expect(w.phase).toBe('GAZE');
    expect(w.current()).toEqual({ phase: 'GAZE', step: 'TL', round: 1 });
    // Complete the gaze rounds on this wizard and confirm DONE.
    let at = 8500;
    let result: ReturnType<CalibrationWizard['push']> = null;
    for (let i = 0; i < 4 * GAZE_ROUNDS && w.phase !== 'DONE'; i++) {
      const step = w.current();
      if (!step) break;
      const d = dot(step.step);
      const out = hold(w, sample(0, 0, d.x, d.y), at);
      if (out) result = out;
      at += HOLD_MS + 100;
    }
    expect(result).not.toBeNull();
    expect(w.phase).toBe('DONE');
    expect(w.current()).toBeNull();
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

  it('medians gaze per dot over both rounds into a quadrilateral', () => {
    const r = run([sample(0, 0), sample(-30, 0), sample(25, 0), sample(0, 15), sample(0, -20)]);
    expect(r?.gazeBounds.TL).toEqual({ x: 0.1, y: 0.2 });
    expect(r?.gazeBounds.TR).toEqual({ x: 0.9, y: 0.2 });
    expect(r?.gazeBounds.BL).toEqual({ x: 0.1, y: 0.8 });
    expect(r?.gazeBounds.BR).toEqual({ x: 0.9, y: 0.8 });
  });

  it('a blink or lost face restarts only the current hold', () => {
    const w = new CalibrationWizard();
    // Half a hold, then an unusable reading (blink/lost), then a full hold.
    for (let t = 0; t < 1000; t += 100) w.push(sample(0, 0), t, true);
    w.push(sample(0, 0), 1100, false);
    expect(w.progress(1100)).toBe(0);
    const result = hold(w, sample(0, 0), 1200);
    expect(result).toBeNull();
    // FORWARD completed after the restart; LEFT is next.
    expect(w.current()).toEqual({ phase: 'HEAD', step: 'LEFT', round: 1 });
  });

  it('a hold shorter than 2 s never completes the step', () => {
    const w = new CalibrationWizard();
    for (let t = 0; t < 1900; t += 33) w.push(sample(0, 0), t, true);
    expect(w.current()?.step).toBe('FORWARD');
    // One more frame crosses the threshold.
    w.push(sample(0, 0), 2000, true);
    expect(w.current()?.step).toBe('LEFT');
  });

  it('median damps outliers within a hold', () => {
    const r = run([
      sample(0, 0),
      sample(-30, 0),
      sample(25, 0),
      sample(0, 15),
      sample(0, -20),
    ]);
    expect(r?.headBounds.yawMin).toBeCloseTo(-30, 5);
  });
});
