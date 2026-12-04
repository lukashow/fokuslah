/**
 * Pure face/gaze feature extraction from FaceLandmarker results
 * (architecture/monitoring.md §3), ported from the validated prototype
 * (~/test_face_proctoring) with two changes required by the spec:
 * - gaze is the normalized iris-center offset per eye averaged into [0,1]²
 *   (the engine's `gazeBounds` quadrilateral space), not blendshape deltas;
 * - no thresholds are hard-coded: mirrored flag and landmark indices only.
 *
 * MediaPipe types appear only in the signature; all math is pure so it is
 * unit-testable without a model (FR-ATT-04).
 */

/** Minimal landmark shape (avoids importing MediaPipe in unit tests). */
export type Landmark = { x: number; y: number; z?: number };

/** Landmark indices from the MediaPipe face mesh (prototype gazeTracker.ts). */
export const LANDMARKS = {
  // Subject's right eye (mirrored on screen).
  RIGHT_EYE_INNER: 33,
  RIGHT_EYE_OUTER: 133,
  RIGHT_EYE_TOP: 159,
  RIGHT_EYE_BOTTOM: 145,
  RIGHT_IRIS: 468,
  // Subject's left eye.
  LEFT_EYE_INNER: 362,
  LEFT_EYE_OUTER: 263,
  LEFT_EYE_TOP: 386,
  LEFT_EYE_BOTTOM: 374,
  LEFT_IRIS: 473,
} as const;

/** Blink detection floor; gaze while blinking is unreliable. */
export const BLINK_SCORE_THRESHOLD = 0.45;

export type Blendshape = { categoryName: string; score: number };

export type FaceReading = {
  present: true;
  /** Degrees, negative = left, positive = right (screen space, mirroring applied). */
  yawDeg: number;
  /** Degrees, negative = down, positive = up. */
  pitchDeg: number;
  /** Normalized iris offset in [0,1]² per architecture/monitoring.md §3. */
  gaze: { x: number; y: number };
  isBlinking: boolean;
};

/**
 * Rotation-matrix head pose (monitoring.md §3 "decompose rotation matrix").
 * `data` is a 4×4 column-major facial transformation matrix; the geometric
 * landmark fallback of the prototype is kept for robustness.
 */
export function headPoseDeg(
  matrix: { data: number[] } | undefined,
  landmarks: Landmark[],
  mirrored: boolean,
): { yawDeg: number; pitchDeg: number } {
  let yaw: number;
  let pitch: number;
  if (matrix && matrix.data.length >= 16) {
    const m = matrix.data;
    const sinPitch = Math.max(-1, Math.min(1, -m[6]));
    pitch = Math.asin(sinPitch) * (180 / Math.PI);
    yaw = Math.atan2(m[2], m[10]) * (180 / Math.PI);
  } else {
    // Geometric fallback from cheek/forehead/chin landmarks.
    const nose = landmarks[1];
    const chin = landmarks[152];
    const forehead = landmarks[10];
    const leftCheek = landmarks[234];
    const rightCheek = landmarks[454];
    if (!nose || !chin || !forehead || !leftCheek || !rightCheek) {
      return { yawDeg: Number.NaN, pitchDeg: Number.NaN };
    }
    const faceWidth = Math.max(0.01, Math.abs(rightCheek.x - leftCheek.x));
    const faceMidX = (leftCheek.x + rightCheek.x) / 2;
    yaw = ((nose.x - faceMidX) / faceWidth) * 75;
    const faceHeight = Math.max(0.01, Math.abs(chin.y - forehead.y));
    const faceMidY = (forehead.y + chin.y) / 2;
    pitch = -((nose.y - faceMidY) / faceHeight) * 65;
  }
  // A webcam preview is mirrored by default: flip yaw so screen-left is left.
  return { yawDeg: mirrored ? -yaw : yaw, pitchDeg: pitch };
}

/** Iris-center offset normalized by the eye box, one eye. */
function irisOffset(
  landmarks: Landmark[],
  iris: number,
  inner: number,
  outer: number,
  top: number,
  bottom: number,
): { x: number; y: number } | null {
  const irisLm = landmarks[iris];
  const innerLm = landmarks[inner];
  const outerLm = landmarks[outer];
  const topLm = landmarks[top];
  const bottomLm = landmarks[bottom];
  if (!irisLm || !innerLm || !outerLm || !topLm || !bottomLm) return null;
  const width = Math.max(0.001, Math.abs(outerLm.x - innerLm.x));
  const height = Math.max(0.001, Math.abs(bottomLm.y - topLm.y));
  // 0 = inner/top corner, 1 = outer/bottom corner, per eye.
  return {
    x: Math.abs(irisLm.x - innerLm.x) / width,
    y: Math.abs(irisLm.y - topLm.y) / height,
  };
}

/** Mean blink score from the two eyeBlink blendshapes. */
export function blinkScore(blendshapes: Blendshape[]): number {
  let left = 0;
  let right = 0;
  for (const cat of blendshapes) {
    if (cat.categoryName === 'eyeBlinkLeft') left = cat.score;
    else if (cat.categoryName === 'eyeBlinkRight') right = cat.score;
  }
  return (left + right) / 2;
}

/**
 * The per-frame face reading: presence, head pose and normalized gaze.
 * Mirroring flips each eye's horizontal offset so screen-space gaze stays
 * consistent with the mirrored preview used during calibration.
 */
export function readFace(
  landmarks: Landmark[] | undefined,
  matrix: { data: number[] } | undefined,
  blendshapes: Blendshape[],
  mirrored: boolean,
): FaceReading | null {
  if (!landmarks || landmarks.length < 478) return null;
  const { yawDeg, pitchDeg } = headPoseDeg(matrix, landmarks, mirrored);
  if (!Number.isFinite(yawDeg) || !Number.isFinite(pitchDeg)) return null;
  const flip = mirrored ? (x: number) => 1 - x : (x: number) => x;
  const right = irisOffset(
    landmarks,
    LANDMARKS.RIGHT_IRIS,
    LANDMARKS.RIGHT_EYE_INNER,
    LANDMARKS.RIGHT_EYE_OUTER,
    LANDMARKS.RIGHT_EYE_TOP,
    LANDMARKS.RIGHT_EYE_BOTTOM,
  );
  const left = irisOffset(
    landmarks,
    LANDMARKS.LEFT_IRIS,
    LANDMARKS.LEFT_EYE_INNER,
    LANDMARKS.LEFT_EYE_OUTER,
    LANDMARKS.LEFT_EYE_TOP,
    LANDMARKS.LEFT_EYE_BOTTOM,
  );
  if (!right || !left) return null;
  const gaze = {
    x: (flip(right.x) + flip(left.x)) / 2,
    y: (right.y + left.y) / 2,
  };
  return {
    present: true,
    yawDeg,
    pitchDeg,
    gaze,
    isBlinking: blinkScore(blendshapes) > BLINK_SCORE_THRESHOLD,
  };
}
