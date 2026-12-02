type Matrix = { rows: number; columns: number; data: Float32Array };
type Point = { x: number; y: number; z: number };

export interface FaceSignal {
  present: boolean;
  yawDeg?: number;
  pitchDeg?: number;
  gaze?: { x: number; y: number };
}

export function extractFace(
  landmarks: Point[][],
  matrices: Matrix[],
): FaceSignal {
  if (landmarks.length === 0) return { present: false };

  const lm = landmarks[0] ?? [];
  const signal: FaceSignal = { present: true };

  if (matrices.length > 0) {
    const mat = matrices[0];
    if (!mat) return signal;
    const { yaw, pitch } = decomposeRotation(mat);
    signal.yawDeg = yaw;
    signal.pitchDeg = pitch;
  }

  const gaze = extractGaze(lm);
  if (gaze) signal.gaze = gaze;

  return signal;
}

function decomposeRotation(m: Matrix): { yaw: number; pitch: number } {
  const d = m.data;
  const r00 = d[0] ?? 0, r10 = d[4] ?? 0, r20 = d[8] ?? 0;

  const pitch = Math.asin(-clamp(r20, -1, 1));
  const yaw =
    Math.abs(r20) < 0.99999
      ? Math.atan2(r10, r00)
      : Math.atan2(-(d[1] ?? 0), d[5] ?? 0);

  return { yaw: yaw * RAD2DEG, pitch: pitch * RAD2DEG };
}

const RAD2DEG = 180 / Math.PI;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

function extractGaze(lm: Point[]): { x: number; y: number } | undefined {
  if (lm.length < 474) return undefined;

  const leftIris = lm[468];
  const rightIris = lm[473];
  if (!leftIris || !rightIris) return undefined;

  const leftEye = irisRatio(lm, leftIris, 33, 133, 159, 145);
  const rightEye = irisRatio(lm, rightIris, 362, 263, 386, 374);

  if (!leftEye || !rightEye) return undefined;

  return {
    x: (leftEye.x + rightEye.x) / 2,
    y: (leftEye.y + rightEye.y) / 2,
  };
}

function irisRatio(
  lm: Point[],
  iris: Point,
  innerIdx: number,
  outerIdx: number,
  topIdx: number,
  bottomIdx: number,
): { x: number; y: number } | undefined {
  const inner = lm[innerIdx];
  const outer = lm[outerIdx];
  const top = lm[topIdx];
  const bottom = lm[bottomIdx];
  if (!inner || !outer || !top || !bottom) return undefined;

  const hDist = dist2d(inner, outer);
  const vDist = dist2d(top, bottom);
  if (hDist < 1e-6 || vDist < 1e-6) return undefined;

  const x = dist2d(inner, iris) / hDist;
  const y = dist2d(top, iris) / vDist;
  return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
}

function dist2d(a: Point, b: Point): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}
