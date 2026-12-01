import type { UserPreferences } from '@fokuslah/schemas';
import type {
  DistractionSource,
  MonitoringComponent,
  ScreenRelevance,
  ViolationEndReason,
} from '@fokuslah/shared';

export type HandHint = 'UNCALIBRATED' | 'MISSING_HANDS' | 'CHECK_FAILED' | 'LOW_FPS';

export type MonitoringConfig = UserPreferences['monitoringDefaults'];
type Point = { x: number; y: number };
/** Numeric projection of the validated, current-version WEBCAM profile. */
export type CameraCalibration = {
  headBounds: { yawMin: number; yawMax: number; pitchMin: number; pitchMax: number } | null;
  gazeBounds: { tl: Point; tr: Point; bl: Point; br: Point } | null;
};

/** A derived observation, never a camera frame or landmarks. Times use the host's adjusted ms. */
export type SignalFrame = {
  t: number;
  source: 'WEBCAM' | 'PHONE_CAMERA';
  face: { present: boolean; yawDeg?: number; pitchDeg?: number; gaze?: Point } | null;
  hands: {
    state: 'WORKING' | 'IDLE' | 'NO_HANDS' | 'PHONE' | 'UNCALIBRATED';
    check: 'PENDING' | 'PASS' | 'NO_HANDS' | 'NOISY';
  } | null;
  phoneDetected: boolean | null;
  fps: number;
};
/** Fresh server observations carry their immutable identity and original checkedAt. */
export type ScreenResult = {
  t: number;
  observationId: string;
  generation: number;
  relevance: ScreenRelevance | 'ERROR';
  confidence: number;
  cached?: boolean;
};
/** Only normalized registrable domains from the consented, bound installation reach this hook. */
export type TabSignal = { t: number; domain: string; generation: number };
export type PresenceSignal = { t: number; androidPresent: boolean; lockdownAcked: boolean };
export type MonitorStatus = 'OK' | 'LOST' | 'DEGRADED' | 'LOW_FPS';
export type EngineOutput =
  | {
      type: 'VIOLATION_STARTED';
      event: { id: string; kind: 'VIOLATION'; source: DistractionSource; startedAt: number };
    }
  | { type: 'VIOLATION_ENDED'; id: string; endedAt: number; endReason: ViolationEndReason }
  | { type: 'ALERT'; source: DistractionSource; repeat: number }
  | { type: 'REQUEST_AUTO_PAUSE'; distractionEventId: string }
  | { type: 'REQUEST_AUTO_RESUME' }
  | { type: 'STATUS'; component: MonitoringComponent; status: MonitorStatus; hint?: HandHint };
