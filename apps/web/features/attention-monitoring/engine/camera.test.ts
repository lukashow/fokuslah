// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CameraMonitor } from './camera';
import type { CameraCalibration, SignalFrame } from './types';

const headBounds = { yawMin: -20, yawMax: 15, pitchMin: -12, pitchMax: 10 };
const gazeBounds = {
  tl: { x: 0.5, y: 0 },
  tr: { x: 1, y: 0.5 },
  bl: { x: 0, y: 0.5 },
  br: { x: 0.5, y: 1 },
};
const profile: CameraCalibration = { headBounds, gazeBounds };
const forward = { present: true, yawDeg: 0, pitchDeg: 0, gaze: { x: 0.5, y: 0.5 } };
const invisible = { present: false };
function frame(t: number, face: SignalFrame['face'] = forward, fps = 10): SignalFrame {
  return { t, face, fps, source: 'WEBCAM', hands: null, phoneDetected: null };
}

describe('CameraMonitor', () => {
  it('uses the share of processed webcam frames in the trailing two seconds (BR-MON-07)', () => {
    const camera = new CameraMonitor(profile, true, true);
    for (let i = 0; i < 10; i++) camera.push(frame(i * 200, i >= 3 ? invisible : forward));
    expect(camera.evaluate(1800).absent).toBe(true); // 7 of 10, including equality
    camera.push(frame(2000)); // Present sample replaces the oldest present sample.
    for (const t of [2200, 2400, 2600]) camera.push(frame(t));
    expect(camera.evaluate(2600).absent).toBe(false); // 6 of 10
    camera.push({ ...frame(2610, invisible), source: 'PHONE_CAMERA' });
    camera.push(frame(2600, invisible));
    camera.push(frame(2599, invisible));
    expect(camera.evaluate(2610).absent).toBe(false);
  });

  it('tests each calibrated head axis with an inclusive five-degree allowance (BR-MON-08)', () => {
    const camera = new CameraMonitor(profile, true, true);
    camera.push(frame(0, { ...forward, yawDeg: -25, pitchDeg: 15 }));
    expect(camera.evaluate(0)).toMatchObject({ headOut: false, gazeInRange: true });
    camera.push(frame(1, { ...forward, yawDeg: 20.01 }));
    expect(camera.evaluate(1)).toMatchObject({ headOut: true, gazeInRange: false, gazeOut: false });
    camera.push(frame(2, { present: true, pitchDeg: -17.01 }));
    expect(camera.evaluate(2).headOut).toBe(true);
  });

  it('uses expanded quadrilateral edges, not the bounding box (BR-MON-09)', () => {
    const camera = new CameraMonitor(profile, true, true);
    camera.push(frame(0, { ...forward, gaze: { x: 1.1, y: 0.5 } }));
    expect(camera.evaluate(0)).toMatchObject({ gazeInRange: true, gazeOut: false });
    camera.push(frame(1, { ...forward, gaze: { x: 0.94, y: 0.94 } }));
    expect(camera.evaluate(1)).toMatchObject({ gazeInRange: false, gazeOut: true });
  });

  it('treats missing head/gaze, invalid calibration and absent face as unknown gaze', () => {
    const camera = new CameraMonitor(profile, true, true);
    for (const [i, face] of [
      invisible,
      { present: true, gaze: { x: 5, y: 5 } },
      { ...forward, gaze: { x: NaN, y: 0 } },
    ].entries()) {
      camera.push(frame(i, face));
      expect(camera.evaluate(i)).toMatchObject({ gazeOut: false, gazeInRange: false });
    }
    for (const calibration of [
      null,
      { ...profile, gazeBounds: { ...gazeBounds, br: gazeBounds.tl } },
    ]) {
      const invalid = new CameraMonitor(calibration, true, true);
      invalid.push(frame(0));
      expect(invalid.evaluate(0)).toMatchObject({ gazeOut: false, gazeInRange: false });
    }
  });

  it('does not emit disabled conditions and does not confuse disabled gaze with in-range gaze', () => {
    const camera = new CameraMonitor(profile, false, false);
    camera.push(frame(0, invisible));
    expect(camera.evaluate(0).absent).toBe(false);
    camera.push(frame(1, { ...forward, yawDeg: 40 }));
    expect(camera.evaluate(1)).toMatchObject({
      headOut: false,
      gazeOut: false,
      gazeInRange: false,
    });
    const gazeOnly = new CameraMonitor(profile, false, true);
    gazeOnly.push(frame(0, { ...forward, gaze: { x: 5, y: 5 } }));
    expect(gazeOnly.evaluate(0).gazeOut).toBe(true);
  });

  it('suspends on missing/stalled/slow frames; reset and recovery discard old evidence (FR-ATT-03)', () => {
    const camera = new CameraMonitor(profile, true, true);
    expect(camera.evaluate(0)).toMatchObject({ suspended: true, status: 'LOST', absent: false });
    camera.push(frame(0, invisible));
    expect(camera.evaluate(1001)).toMatchObject({
      suspended: true,
      status: 'DEGRADED',
      absent: false,
    });
    expect(camera.evaluate(10001)).toMatchObject({ status: 'LOW_FPS', absent: false });
    camera.push(frame(12000, invisible, 0.8));
    camera.push(frame(22000, invisible, 0.8));
    expect(camera.evaluate(22000)).toMatchObject({ status: 'DEGRADED', absent: false });
    expect(camera.evaluate(22001)).toMatchObject({ status: 'LOW_FPS', absent: false });
    camera.push(frame(22010));
    expect(camera.evaluate(22010)).toMatchObject({ status: 'OK', suspended: false, absent: false });
    camera.push(frame(22020, null));
    expect(camera.evaluate(22020)).toMatchObject({
      status: 'LOST',
      gazeInRange: false,
      absent: false,
    });
    camera.reset();
    expect(camera.evaluate(23000)).toMatchObject({ status: 'LOST', suspended: true });
  });
});
