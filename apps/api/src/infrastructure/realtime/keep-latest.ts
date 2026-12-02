/**
 * realtime.md §4: `companion:calibration` and `companion:hand-profile` are limited to one
 * per interval per direction but never dropped — the latest pending message is delivered
 * when the interval ends (last write wins).
 */
export class KeepLatestThrottle<T> {
  private last = Number.NEGATIVE_INFINITY;
  private pending?: T;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly intervalMs: number,
    private readonly deliver: (value: T) => void,
    private readonly now: () => number = Date.now,
  ) {}

  push(value: T): void {
    const wait = this.last + this.intervalMs - this.now();
    if (wait <= 0 && !this.timer) {
      this.last = this.now();
      this.deliver(value);
      return;
    }
    this.pending = value;
    this.timer ??= setTimeout(() => this.flush(), Math.max(0, wait));
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    this.pending = undefined;
  }

  private flush(): void {
    this.timer = undefined;
    const value = this.pending;
    this.pending = undefined;
    if (value === undefined) return;
    this.last = this.now();
    this.deliver(value);
  }
}
