import { describe, expect, it } from 'vitest';
import { extractFace } from './face-extract';

function makePoint(x: number, y: number, z = 0) {
  return { x, y, z };
}

function identityMatrix() {
  return {
    rows: 4,
    columns: 4,
    data: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  };
}

describe('extractFace', () => {
  it('returns present=false when no landmarks', () => {
    const result = extractFace([], []);
    expect(result.present).toBe(false);
  });

  it('returns present=true with identity matrix => ~0 yaw/pitch', () => {
    const landmarks = Array.from({ length: 478 }, () => makePoint(0.5, 0.5));
    const result = extractFace([landmarks], [identityMatrix()]);
    expect(result.present).toBe(true);
    expect(result.yawDeg).toBeCloseTo(0, 1);
    expect(result.pitchDeg).toBeCloseTo(0, 1);
  });

  it('extracts gaze from iris landmarks', () => {
    const landmarks = Array.from({ length: 478 }, () => makePoint(0.5, 0.5));
    landmarks[33] = makePoint(0.3, 0.5);
    landmarks[133] = makePoint(0.7, 0.5);
    landmarks[159] = makePoint(0.5, 0.3);
    landmarks[145] = makePoint(0.5, 0.7);
    landmarks[468] = makePoint(0.5, 0.5);

    landmarks[362] = makePoint(0.3, 0.5);
    landmarks[263] = makePoint(0.7, 0.5);
    landmarks[386] = makePoint(0.5, 0.3);
    landmarks[374] = makePoint(0.5, 0.7);
    landmarks[473] = makePoint(0.5, 0.5);

    const result = extractFace([landmarks], [identityMatrix()]);
    expect(result.gaze).toBeDefined();
    expect(result.gaze!.x).toBeCloseTo(0.5, 1);
    expect(result.gaze!.y).toBeCloseTo(0.5, 1);
  });

  it('returns no gaze when fewer than 474 landmarks', () => {
    const landmarks = Array.from({ length: 400 }, () => makePoint(0.5, 0.5));
    const result = extractFace([landmarks], [identityMatrix()]);
    expect(result.present).toBe(true);
    expect(result.gaze).toBeUndefined();
  });
});
