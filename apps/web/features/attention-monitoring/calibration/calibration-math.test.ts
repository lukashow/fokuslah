import { describe, expect, it } from 'vitest';
import { computeGazeBounds, computeHeadBounds } from './calibration-math';

describe('computeHeadBounds', () => {
  it('computes median yaw/pitch from extreme samples', () => {
    const baseline = { yaw: 0, pitch: 0 };
    const bounds = computeHeadBounds(
      {
        left: [{ yaw: -15, pitch: 0 }, { yaw: -20, pitch: 0 }, { yaw: -17, pitch: 0 }],
        right: [{ yaw: 15, pitch: 0 }, { yaw: 20, pitch: 0 }, { yaw: 17, pitch: 0 }],
        up: [{ yaw: 0, pitch: -10 }, { yaw: 0, pitch: -15 }, { yaw: 0, pitch: -12 }],
        down: [{ yaw: 0, pitch: 10 }, { yaw: 0, pitch: 15 }, { yaw: 0, pitch: 12 }],
      },
      baseline,
    );

    expect(bounds.yawMin).toBe(-17);
    expect(bounds.yawMax).toBe(17);
    expect(bounds.pitchMin).toBe(-12);
    expect(bounds.pitchMax).toBe(12);
    expect(bounds.baseline).toEqual(baseline);
  });

  it('swaps if left/right are reversed', () => {
    const baseline = { yaw: 5, pitch: 0 };
    const bounds = computeHeadBounds(
      {
        left: [{ yaw: 10, pitch: 0 }],
        right: [{ yaw: -10, pitch: 0 }],
        up: [{ yaw: 0, pitch: 5 }],
        down: [{ yaw: 0, pitch: -5 }],
      },
      baseline,
    );
    expect(bounds.yawMin).toBeLessThan(bounds.yawMax);
    expect(bounds.pitchMin).toBeLessThan(bounds.pitchMax);
  });
});

describe('computeGazeBounds', () => {
  it('computes median corners', () => {
    const bounds = computeGazeBounds({
      TL: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }, { x: 0.15, y: 0.15 }],
      TR: [{ x: 0.8, y: 0.1 }, { x: 0.9, y: 0.2 }, { x: 0.85, y: 0.15 }],
      BL: [{ x: 0.1, y: 0.8 }, { x: 0.2, y: 0.9 }, { x: 0.15, y: 0.85 }],
      BR: [{ x: 0.8, y: 0.8 }, { x: 0.9, y: 0.9 }, { x: 0.85, y: 0.85 }],
    });

    expect(bounds.TL.x).toBeCloseTo(0.15);
    expect(bounds.TL.y).toBeCloseTo(0.15);
    expect(bounds.BR.x).toBeCloseTo(0.85);
    expect(bounds.BR.y).toBeCloseTo(0.85);
  });
});
