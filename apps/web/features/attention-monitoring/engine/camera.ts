import {
  FACE_ABSENCE_MIN_SHARE,
  FACE_ABSENCE_WINDOW_MS,
  GAZE_MARGIN_RATIO,
  HEAD_MARGIN_DEGREES,
  MONITORING_LOW_FPS_SECONDS,
  MONITORING_MIN_FPS,
} from '@fokuslah/shared';
import type { CameraCalibration, MonitorStatus, SignalFrame } from './types';

type Point = NonNullable<NonNullable<SignalFrame['face']>['gaze']>;
type Conditions = {
  absent: boolean;
  headOut: boolean;
  gazeOut: boolean;
  gazeInRange: boolean;
  headKnown: boolean;
  gazeKnown: boolean;
  suspended: boolean;
  status: MonitorStatus;
};

function unavailable(status: MonitorStatus): Conditions {
  return {
    absent: false,
    headOut: false,
    gazeOut: false,
    gazeInRange: false,
    headKnown: false,
    gazeKnown: false,
    suspended: true,
    status,
  };
}

const finite = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n);
const finitePoint = (p: Point) => finite(p.x) && finite(p.y);
const cross = (a: Point, b: Point, p: Point) =>
  (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/** Keep the calibrated edges, including for mirrored or skewed quadrilaterals (BR-MON-09). */
export function gazeTest(bounds: CameraCalibration['gazeBounds']) {
  if (!bounds) return null;
  const { tl, tr, br, bl } = bounds;
  if (![tl, tr, br, bl].every(finitePoint)) return null;
  const xs = [tl.x, tr.x, br.x, bl.x];
  const ys = [tl.y, tr.y, br.y, bl.y];
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  const centerX = Math.min(...xs) + width / 2;
  const centerY = Math.min(...ys) + height / 2;
  const tolerance = Number.EPSILON * width * height * 4;
  const turns = [cross(tl, tr, br), cross(tr, br, bl), cross(br, bl, tl), cross(bl, tl, tr)];
  if (!turns.every((v) => v > tolerance) && !turns.every((v) => v < -tolerance)) return null;
  return (point: Point) => {
    // Invert the expansion instead of inflating an axis-aligned bounding box.
    const scale = 1 + 2 * GAZE_MARGIN_RATIO;
    const p = {
      x: centerX + (point.x - centerX) / scale,
      y: centerY + (point.y - centerY) / scale,
    };
    const sides = [cross(tl, tr, p), cross(tr, br, p), cross(br, bl, p), cross(bl, tl, p)];
    return sides.every((v) => v >= -tolerance) || sides.every((v) => v <= tolerance);
  };
}

/** Consumes numeric webcam observations only; a stalled worker never supplies absence evidence. */
export class CameraMonitor {
  private readonly inPolygon: ReturnType<typeof gazeTest>;
  private last: Pick<SignalFrame, 't' | 'face' | 'fps'> | null = null;
  private lowSince: number | null = null;
  private window: { t: number; absent: boolean }[] = [];

  constructor(
    private readonly profile: CameraCalibration | null,
    private readonly faceEnabled: boolean,
    private readonly gazeEnabled: boolean,
  ) {
    this.inPolygon = gazeTest(profile?.gazeBounds ?? null);
  }

  reset(): void {
    this.last = null;
    this.lowSince = null;
    this.window = [];
  }

  private trim(now: number): void {
    this.window = this.window.filter(({ t }) => t > now - FACE_ABSENCE_WINDOW_MS);
  }

  push({ t, fps, face, source }: SignalFrame): void {
    if (source !== 'WEBCAM' || !finite(t) || (this.last && t <= this.last.t)) return;
    if (this.last && t - this.last.t > 1000 / MONITORING_MIN_FPS) this.window = [];
    this.last = { t, fps, face };
    this.lowSince = finite(fps) && fps < MONITORING_MIN_FPS ? (this.lowSince ?? t) : null;
    if (!face || !finite(fps) || this.lowSince !== null) {
      this.window = [];
      return;
    }
    this.trim(t);
    this.window.push({ t, absent: !face.present });
  }

  evidenceCutoff(): number | undefined {
    if (!this.last) return undefined;
    return (
      this.lowSince ??
      (!this.last.face || !finite(this.last.fps)
        ? this.last.t
        : this.last.t + 1000 / MONITORING_MIN_FPS)
    );
  }

  evaluate(now: number): Conditions {
    const last = this.last;
    if (!last || !finite(now) || now < last.t) return unavailable('LOST');
    const age = now - last.t;
    const slowFor = this.lowSince === null ? age : now - this.lowSince;
    if (slowFor > MONITORING_LOW_FPS_SECONDS * 1000) return unavailable('LOW_FPS');
    if (!last.face) return unavailable('LOST');
    if (age > 1000 / MONITORING_MIN_FPS || this.lowSince !== null || !finite(last.fps)) {
      return unavailable('DEGRADED');
    }
    this.trim(now);
    const absent =
      this.faceEnabled &&
      this.window.filter((f) => f.absent).length / this.window.length >= FACE_ABSENCE_MIN_SHARE;
    const { present, yawDeg, pitchDeg, gaze } = last.face;
    const head = this.profile?.headBounds;
    const validHead =
      head &&
      [head.yawMin, head.yawMax, head.pitchMin, head.pitchMax].every(finite) &&
      head.yawMin <= head.yawMax &&
      head.pitchMin <= head.pitchMax;
    const outside =
      present &&
      !!validHead &&
      ((finite(yawDeg) &&
        (yawDeg < head.yawMin - HEAD_MARGIN_DEGREES ||
          yawDeg > head.yawMax + HEAD_MARGIN_DEGREES)) ||
        (finite(pitchDeg) &&
          (pitchDeg < head.pitchMin - HEAD_MARGIN_DEGREES ||
            pitchDeg > head.pitchMax + HEAD_MARGIN_DEGREES)));
    const headInRange = present && !!validHead && finite(yawDeg) && finite(pitchDeg) && !outside;
    const gazeKnown =
      this.gazeEnabled && headInRange && gaze && finitePoint(gaze) && this.inPolygon;
    const inside = gazeKnown ? gazeKnown(gaze) : null;
    return {
      absent,
      headOut: this.faceEnabled && outside,
      gazeOut: inside === false,
      gazeInRange: inside === true,
      headKnown: absent || !present || outside || headInRange,
      gazeKnown: absent || !present || outside || inside !== null,
      suspended: false,
      status: 'OK',
    };
  }
}
