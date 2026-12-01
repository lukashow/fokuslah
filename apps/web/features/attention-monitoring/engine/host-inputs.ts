import { MOBILE_PRESENCE_TIMEOUT_SECONDS, type DistractionSource } from '@fokuslah/shared';
import { CameraMonitor } from './camera';
import type { EpisodeCondition } from './episodes';
import { HandMonitor } from './hand';
import type {
  CameraCalibration,
  EngineOutput,
  MonitoringConfig,
  PresenceSignal,
  SignalFrame,
} from './types';

function condition(
  source: DistractionSource,
  active: boolean,
  suspended: boolean,
  seconds: number,
  cutoff?: number,
): EpisodeCondition {
  return {
    source,
    state: suspended ? 'suspended' : active ? 'active' : 'clear',
    graceMs: seconds * 1000,
    ...(suspended && cutoff !== undefined ? { since: cutoff } : {}),
  };
}

/** Projects derived camera/companion inputs into simultaneous, independently timed conditions. */
export class HostInputs {
  readonly hand = new HandMonitor();
  readonly camera: CameraMonitor;
  private presence: PresenceSignal | null = null;
  constructor(
    private readonly config: MonitoringConfig,
    calibration: CameraCalibration | null,
    private readonly enforcementEnabled: boolean,
  ) {
    this.camera = new CameraMonitor(calibration, this.enabled('FACE'), this.enabled('GAZE'));
  }
  enabled(c: MonitoringConfig['components'][number]): boolean {
    return this.config.components.includes(c);
  }
  private get hasHand(): boolean {
    return this.enabled('HAND') && this.config.handSource === 'PHONE_CAMERA';
  }

  reset(): void {
    this.hand.reset();
    this.camera.reset();
    this.presence = null;
  }
  pushPresence(signal: PresenceSignal): void {
    if (this.enforcementEnabled && this.enabled('MOBILE_PRESENCE')) this.presence = signal;
  }

  push(frame: SignalFrame): EpisodeCondition[] {
    // Expire any previous streak before accepting a new sample after silence, even if no tick ran.
    if (frame.source === 'PHONE_CAMERA' && this.hasHand) {
      const cutoff = this.hand.evidenceCutoff();
      const expired = this.hand.evaluate(frame.t).suspended;
      this.hand.push(frame);
      return expired
        ? [
            condition('HAND_IDLE', false, true, 0, cutoff),
            condition('PHONE_IN_HAND', false, true, 0, cutoff),
          ]
        : [];
    }
    if (frame.source === 'WEBCAM' && (this.enabled('FACE') || this.enabled('GAZE'))) {
      const cutoff = this.camera.evidenceCutoff();
      const expired = this.camera.evaluate(frame.t).suspended;
      this.camera.push(frame);
      return expired
        ? (['FACE_ABSENT', 'HEAD_OUT_OF_RANGE', 'GAZE_OUT_OF_RANGE'] as const).map((source) =>
            condition(source, false, true, 0, cutoff),
          )
        : [];
    }
    return [];
  }

  evaluate(t: number): {
    conditions: EpisodeCondition[];
    statuses: Extract<EngineOutput, { type: 'STATUS' }>[];
  } {
    const { violationGraceSeconds: grace, handIdleThresholdSeconds: idleThreshold } = this.config;
    const cam = this.camera.evaluate(t);
    const conditions: EpisodeCondition[] = [];
    const statuses: Extract<EngineOutput, { type: 'STATUS' }>[] = [];
    if (this.enabled('FACE')) {
      conditions.push(
        condition('FACE_ABSENT', cam.absent, cam.suspended, grace, this.camera.evidenceCutoff()),
        condition(
          'HEAD_OUT_OF_RANGE',
          cam.headOut && !cam.absent,
          cam.suspended || !cam.headKnown,
          grace,
          cam.suspended ? this.camera.evidenceCutoff() : undefined,
        ),
      );
      statuses.push({ type: 'STATUS', component: 'FACE', status: cam.status });
    }
    if (this.enabled('GAZE')) {
      conditions.push(
        condition(
          'GAZE_OUT_OF_RANGE',
          cam.gazeOut && !cam.absent && !cam.headOut,
          cam.suspended || !cam.gazeKnown,
          grace,
          cam.suspended ? this.camera.evidenceCutoff() : undefined,
        ),
      );
      statuses.push({ type: 'STATUS', component: 'GAZE', status: cam.status });
    }
    if (this.hasHand) {
      const cutoff = this.hand.evidenceCutoff();
      const hand = this.hand.evaluate(t);
      conditions.push(
        condition('PHONE_IN_HAND', hand.phone, hand.suspended, grace, cutoff),
        condition(
          'HAND_IDLE',
          hand.idle && !cam.gazeInRange,
          hand.suspended || hand.idleSuspended,
          idleThreshold,
          hand.suspended ? cutoff : undefined,
        ),
      );
      statuses.push({
        type: 'STATUS',
        component: 'HAND',
        status: hand.status,
        ...(hand.hint ? { hint: hand.hint } : {}),
      });
    }
    if (this.enforcementEnabled && this.enabled('MOBILE_PRESENCE'))
      conditions.push(
        condition(
          'MOBILE_DISCONNECTED',
          !this.presence?.androidPresent || !this.presence.lockdownAcked,
          false,
          MOBILE_PRESENCE_TIMEOUT_SECONDS,
        ),
      );
    return { conditions, statuses };
  }
}
