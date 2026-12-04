// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  BLINK_SCORE_THRESHOLD,
  blinkScore,
  headPoseDeg,
  readFace,
  type Blendshape,
  type Landmark,
} from './feature-extraction';

/** Unit landmarks: identity box so hand-built fixtures stay readable. */
function eyeFixture(irisX: number, irisY: number): Landmark[] {
  const lm: Landmark[] = new Array(478).fill(null).map(() => ({ x: 0, y: 0 }));
  // Subject's right eye: inner 33 (x=0.4), outer 133 (x=0.5), top 159, bottom 145.
  lm[33] = { x: 0.4, y: 0.5 };
  lm[133] = { x: 0.5, y: 0.5 };
  lm[159] = { x: 0.45, y: 0.45 };
  lm[145] = { x: 0.45, y: 0.55 };
  // Subject's left eye: inner 362 (x=0.5), outer 263 (x=0.6), top 386, bottom 374.
  lm[362] = { x: 0.5, y: 0.5 };
  lm[263] = { x: 0.6, y: 0.5 };
  lm[386] = { x: 0.55, y: 0.45 };
  lm[374] = { x: 0.55, y: 0.55 };
  // Irises at the requested offsets.
  lm[468] = { x: 0.4 + irisX * 0.1, y: 0.45 + irisY * 0.1 };
  lm[473] = { x: 0.5 + irisX * 0.1, y: 0.45 + irisY * 0.1 };
  // Pose fallback landmarks (nose 1, chin 152, forehead 10, cheeks 234/454).
  lm[1] = { x: 0.5, y: 0.5 };
  lm[152] = { x: 0.5, y: 0.7 };
  lm[10] = { x: 0.5, y: 0.3 };
  lm[234] = { x: 0.4, y: 0.5 };
  lm[454] = { x: 0.6, y: 0.5 };
  return lm;
}

const blinks = (score: number): Blendshape[] => [
  { categoryName: 'eyeBlinkLeft', score },
  { categoryName: 'eyeBlinkRight', score },
];

describe('headPoseDeg', () => {
  it('decomposes a rotation matrix into yaw and pitch degrees', () => {
    // Identity → 0/0.
    const identity = { data: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
    expect(headPoseDeg(identity, [], true).yawDeg).toBeCloseTo(0, 5);
    expect(headPoseDeg(identity, [], true).pitchDeg).toBeCloseTo(0, 5);
    // Pitch: sin(pitch) = -m[6] → m[6] = -sin(20°).
    const pitch20 = { data: [...identity.data] };
    pitch20.data[6] = -Math.sin((20 * Math.PI) / 180);
    expect(headPoseDeg(pitch20, [], false).pitchDeg).toBeCloseTo(20, 5);
    // Yaw: atan2(m[2], m[10]) → m[2] = sin(30°), m[10] = cos(30°).
    const yaw30 = { data: [...identity.data] };
    yaw30.data[2] = Math.sin((30 * Math.PI) / 180);
    yaw30.data[10] = Math.cos((30 * Math.PI) / 180);
    expect(headPoseDeg(yaw30, [], false).yawDeg).toBeCloseTo(30, 5);
  });

  it('mirroring flips yaw sign so screen-left stays left', () => {
    const yaw = { data: [1, 0, 0, 0, 0, 1, 0, 0, 0.5, 0, Math.sqrt(0.75), 0, 0, 0, 0, 1] };
    const raw = headPoseDeg(yaw, [], false).yawDeg;
    expect(headPoseDeg(yaw, [], true).yawDeg).toBeCloseTo(-raw, 5);
  });

  it('falls back to geometric landmarks when the matrix is missing', () => {
    const lm = eyeFixture(0.5, 0.5);
    lm[1] = { x: 0.55, y: 0.5 }; // nose right of the face midline
    const { yawDeg } = headPoseDeg(undefined, lm, false);
    // 0.05/0.2 * 75 = 18.75° to the subject's right; unmirrored positive.
    expect(yawDeg).toBeCloseTo(18.75, 3);
    expect(headPoseDeg(undefined, lm, true).yawDeg).toBeCloseTo(-18.75, 3);
  });

  it('returns NaN pose when fallback landmarks are incomplete', () => {
    expect(headPoseDeg(undefined, [], true)).toEqual({
      yawDeg: Number.NaN,
      pitchDeg: Number.NaN,
    });
  });
});

describe('blinkScore', () => {
  it('averages the two eye blink blendshapes', () => {
    expect(blinkScore(blinks(0.2))).toBeCloseTo(0.2);
    expect(blinkScore([{ categoryName: 'eyeBlinkLeft', score: 0.6 }])).toBeCloseTo(0.3);
    expect(
      BLINK_SCORE_THRESHOLD > blinkScore([{ categoryName: 'eyeBlinkLeft', score: 0.4 }]),
    ).toBe(true);
  });
});

describe('readFace', () => {
  it('returns null when no face or too few landmarks (no iris points)', () => {
    expect(readFace(undefined, undefined, [], true)).toBeNull();
    expect(readFace(new Array(200).fill({ x: 0, y: 0 }), undefined, [], true)).toBeNull();
  });

  it('normalizes iris offsets to [0,1]² and averages both eyes', () => {
    const reading = readFace(eyeFixture(0.5, 0.5), undefined, [], true);
    expect(reading).not.toBeNull();
    expect(reading?.gaze.x).toBeCloseTo(0.5, 5);
    expect(reading?.gaze.y).toBeCloseTo(0.5, 5);
    expect(reading?.present).toBe(true);
    expect(reading?.isBlinking).toBe(false);
  });

  it('mirroring flips horizontal offsets so gaze matches the mirrored preview', () => {
    // Iris at 0.25 of each eye box: mirrored x = 1 - 0.25 = 0.75.
    const mirrored = readFace(eyeFixture(0.25, 0.5), undefined, [], true);
    const unmirrored = readFace(eyeFixture(0.25, 0.5), undefined, [], false);
    expect(mirrored?.gaze.x).toBeCloseTo(0.75, 5);
    expect(unmirrored?.gaze.x).toBeCloseTo(0.25, 5);
    // Vertical is unaffected.
    expect(mirrored?.gaze.y).toBeCloseTo(unmirrored?.gaze.y ?? -1, 5);
  });

  it('clamps readings while blinking (flagged, never dropped)', () => {
    const reading = readFace(eyeFixture(0.5, 0.5), undefined, blinks(0.6), true);
    expect(reading?.isBlinking).toBe(true);
    expect(reading?.gaze).toBeDefined();
  });
});
