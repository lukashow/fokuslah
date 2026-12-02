import type { CalibrationHeadBounds, CalibrationGazeBounds } from '@fokuslah/schemas';

type Point = { x: number; y: number };

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1]! + sorted[mid]!) / 2
    : sorted[mid]!;
}

export function computeHeadBounds(
  extremes: {
    left: { yaw: number; pitch: number }[];
    right: { yaw: number; pitch: number }[];
    up: { yaw: number; pitch: number }[];
    down: { yaw: number; pitch: number }[];
  },
  baseline: { yaw: number; pitch: number },
): CalibrationHeadBounds {
  const yawValues = [
    ...extremes.left.map((s) => s.yaw),
    ...extremes.right.map((s) => s.yaw),
  ];
  const pitchValues = [
    ...extremes.up.map((s) => s.pitch),
    ...extremes.down.map((s) => s.pitch),
  ];

  const yawMin = median(extremes.left.map((s) => s.yaw));
  const yawMax = median(extremes.right.map((s) => s.yaw));
  const pitchMin = median(extremes.up.map((s) => s.pitch));
  const pitchMax = median(extremes.down.map((s) => s.pitch));

  return {
    yawMin: Math.min(yawMin, yawMax),
    yawMax: Math.max(yawMin, yawMax),
    pitchMin: Math.min(pitchMin, pitchMax),
    pitchMax: Math.max(pitchMin, pitchMax),
    baseline,
  };
}

export function computeGazeBounds(
  corners: {
    TL: Point[];
    TR: Point[];
    BL: Point[];
    BR: Point[];
  },
): CalibrationGazeBounds {
  return {
    TL: medianPoint(corners.TL),
    TR: medianPoint(corners.TR),
    BL: medianPoint(corners.BL),
    BR: medianPoint(corners.BR),
  };
}

function medianPoint(points: Point[]): Point {
  return {
    x: median(points.map((p) => p.x)),
    y: median(points.map((p) => p.y)),
  };
}
