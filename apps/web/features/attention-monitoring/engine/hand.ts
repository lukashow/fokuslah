import {
  COMPANION_DISCONNECT_SECONDS,
  HAND_ABSENT_ALERT_SECONDS,
  MONITORING_LOW_FPS_SECONDS,
  MONITORING_MIN_FPS,
} from '@fokuslah/shared';
import type { HandHint, MonitorStatus, SignalFrame } from './types';

type Hands = NonNullable<SignalFrame['hands']>;
type HandConditions = {
  idle: boolean;
  phone: boolean;
  suspended: boolean;
  idleSuspended: boolean;
  hint: HandHint | null;
  status: MonitorStatus;
};

/** Host-side gates only. The bound companion classifies hand activity and checks calibration. */
export class HandMonitor {
  private calibrated = false;
  private last: { t: number; state: Hands['state'] } | null = null;
  private absentAt: number | null = null;
  private lowFpsAt: number | null = null;
  private failedCheck: 'NO_HANDS' | 'NOISY' | null = null;

  setCalibration(usable: boolean): void {
    this.calibrated = usable;
    this.failedCheck = null;
    this.absentAt = null;
    // Do not reinterpret old motion with a new profile; a held phone is calibration independent.
    if (this.last && this.last.state !== 'PHONE')
      this.last = { t: this.last.t, state: 'UNCALIBRATED' };
  }

  /** A pause or break clears the previous interval, not this binding's calibration. */
  reset(): void {
    this.last = null;
    this.absentAt = null;
    this.lowFpsAt = null;
    this.failedCheck = null;
  }

  disconnect(): void {
    this.reset();
    this.calibrated = false;
  }

  private expired(t: number): boolean {
    return this.last !== null && t - this.last.t >= COMPANION_DISCONNECT_SECONDS * 1000;
  }

  evidenceCutoff(): number | undefined {
    if (!this.last) return undefined;
    return Math.min(
      this.last.t + COMPANION_DISCONNECT_SECONDS * 1000,
      this.lowFpsAt === null ? Infinity : this.lowFpsAt + MONITORING_LOW_FPS_SECONDS * 1000,
    );
  }

  private tooSlow(t: number): boolean {
    return this.lowFpsAt !== null && t - this.lowFpsAt > MONITORING_LOW_FPS_SECONDS * 1000;
  }

  push({ source, hands, fps, t }: SignalFrame): void {
    if (source !== 'PHONE_CAMERA' || !hands || !Number.isFinite(t) || !Number.isFinite(fps)) return;
    if (this.last && t < this.last.t) return;
    if (this.expired(t)) this.disconnect();
    if (this.tooSlow(t) && fps >= MONITORING_MIN_FPS) this.reset();
    this.lowFpsAt = fps < MONITORING_MIN_FPS ? (this.lowFpsAt ?? t) : null;
    this.last = { t, state: hands.state };
    if (hands.state === 'UNCALIBRATED') this.setCalibration(false);
    if (this.calibrated) {
      if (hands.check === 'PASS') this.failedCheck = null;
      if (hands.check === 'NO_HANDS' || hands.check === 'NOISY') this.failedCheck = hands.check;
    }
    this.absentAt =
      this.calibrated && hands.state === 'NO_HANDS' && !this.tooSlow(t)
        ? (this.absentAt ?? t)
        : null;
  }

  evaluate(now: number): HandConditions {
    if (this.expired(now)) this.disconnect();
    if (!this.last) {
      return {
        idle: false,
        phone: false,
        suspended: true,
        idleSuspended: true,
        hint: null,
        status: 'LOST',
      };
    }
    const slow = this.tooSlow(now);
    const missing =
      !slow && this.absentAt !== null && now - this.absentAt > HAND_ABSENT_ALERT_SECONDS * 1000;
    let hint: HandHint | null = null;
    if (!this.calibrated) hint = 'UNCALIBRATED';
    else if (this.failedCheck === 'NO_HANDS' || missing) hint = 'MISSING_HANDS';
    else if (this.failedCheck === 'NOISY') hint = 'CHECK_FAILED';
    else if (slow) hint = 'LOW_FPS';
    return {
      idle: hint === null && this.last.state === 'IDLE',
      phone: !slow && this.last.state === 'PHONE',
      suspended: slow,
      idleSuspended: hint !== null,
      hint,
      status: slow ? 'LOW_FPS' : hint ? 'DEGRADED' : 'OK',
    };
  }
}
