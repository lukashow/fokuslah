import type { UpsertDistractionEventInput } from '@fokuslah/schemas';
/** FR-ATT-05/FR-SES-07: RAM-only, idempotent event metadata; never queues timer commands or images. */
export class ScreenEventBuffer {
  private pending = new Map<string, UpsertDistractionEventInput>();
  private work: Promise<boolean> = Promise.resolve(true);
  private retry?: ReturnType<typeof setTimeout>;
  private backoff = 1000;
  private deadline = Infinity;
  constructor(
    private readonly save: (rows: UpsertDistractionEventInput[]) => Promise<void>,
    private readonly owner: () => boolean,
    private readonly failed: () => void,
    private readonly saved: (rows: UpsertDistractionEventInput[]) => Promise<void>,
  ) {}
  add(rows: UpsertDistractionEventInput[]) {
    for (const row of rows) this.pending.set(row.id, row);
    return this.flush();
  }
  flush() {
    clearTimeout(this.retry);
    this.retry = undefined;
    this.work = this.work.then(async () => {
      while (this.pending.size) {
        if (!this.owner() || Date.now() > this.deadline) {
          this.pending.clear();
          return false;
        }
        const batch = Array.from(this.pending.values()).slice(0, 100);
        try {
          await this.save(batch);
        } catch {
          this.failed();
          if (!this.retry) {
            this.retry = setTimeout(() => {
              this.retry = undefined;
              void this.flush();
            }, this.backoff);
            this.backoff = Math.min(30000, this.backoff * 2);
          }
          return false;
        }
        for (const row of batch) if (this.pending.get(row.id) === row) this.pending.delete(row.id);
        this.backoff = 1000;
        try {
          await this.saved(batch);
        } catch {
          this.failed();
        }
      }
      return true;
    });
    return this.work;
  }
  finish() {
    // Five-minute late metadata window (FR-SES-07), even if the live UI has unmounted.
    this.deadline = Date.now() + 5 * 60 * 1000;
    return this.flush();
  }
}
