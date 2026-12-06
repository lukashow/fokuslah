import {
  SCREEN_CONFIRM_DELAY_SECONDS,
  SCREEN_HEARTBEAT_MAX_SECONDS,
  SCREEN_HEARTBEAT_SECONDS,
  SCREEN_MIN_DISPATCH_GAP_SECONDS,
} from '@fokuslah/shared';

const gap = SCREEN_MIN_DISPATCH_GAP_SECONDS * 1000;
const confirmDelay = SCREEN_CONFIRM_DELAY_SECONDS * 1000;

/** No timers or buffers. Throttled/hidden tabs call take once when they next get CPU. */
export class ScreenCadence {
  detectorSilentSince(lastProgress: number, now: number): boolean {
    return now - lastProgress >= this.heartbeat;
  }
  private heartbeat = SCREEN_HEARTBEAT_SECONDS * 1000;
  configure(seconds?: number): void {
    this.heartbeat =
      1000 *
      (seconds !== undefined &&
      Number.isInteger(seconds) &&
      seconds > 0 &&
      seconds <= SCREEN_HEARTBEAT_MAX_SECONDS
        ? seconds
        : SCREEN_HEARTBEAT_SECONDS);
  }
  private last = -Infinity;
  private baseline = true;
  private dirty = false;
  private pendingSince?: number;
  private confirmAt = Infinity;
  private backoffUntil = -Infinity;
  reset(): void {
    this.baseline = true;
    this.dirty = false;
    this.pendingSince = undefined;
    this.confirmAt = Infinity;
    // Preserve the inter-dispatch gap and provider backoff across generation changes.
  }
  /** Coalesce worker notifications without moving the mandatory heartbeat or confirmation. */
  change(): void {
    this.dirty = true;
  }
  unchanged(): void {
    this.dirty = false;
  }
  evidence(first: number | undefined, received: number): void {
    if (first === this.pendingSince) return;
    this.pendingSince = first;
    this.confirmAt = first === undefined ? Infinity : received + confirmDelay;
  }
  failure(now: number): void {
    this.dirty = false;
    this.backoffUntil = now + this.heartbeat;
  }
  /** A slow grab/encode must not collapse the gap between actual provider dispatches. */
  dispatched(now: number): void {
    this.last = Math.max(now, this.last);
  }
  take(now: number): boolean {
    if (!Number.isFinite(now) || now < this.last + gap || now < this.backoffUntil) return false;
    if (!this.baseline && !this.dirty && now < this.confirmAt && now < this.last + this.heartbeat)
      return false;
    this.baseline = false;
    this.dirty = false;
    // An ordinary dispatch after the deadline is also the single fresh confirmation.
    if (now >= this.confirmAt) this.confirmAt = Infinity;
    this.last = now;
    return true;
  }
}
