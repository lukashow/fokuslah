import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import type { BoundBrowser } from './screen-binding-store';

/** Snapshot once. A retry may clear only these binding IDs, never a replacement
 * installed while Redis/room enumeration was unavailable. Concurrent secondary
 * disconnects also work if the old primary's cleanup has not committed yet. */
export async function observedBindingsAtLoss(
  rows: BoundBrowser[],
  socket: string,
  device: string | undefined,
  last: boolean,
  at: number,
  isLive: (id: string) => Promise<boolean>,
) {
  const ids = new Set<string>();
  for (const b of rows) {
    if ((b.attachedAt ?? b.since) > at) continue;
    if (
      b.host === socket ||
      b.source === socket ||
      (last && b.device === device && (!b.source || !(await isLive(b.source))))
    )
      ids.add(b.id);
  }
  return ids;
}

/** Keep the original observation alive if the Redis adapter / initial CAS is
 * temporarily unavailable. An observer restart before journaling is not durable. */
@Injectable()
export class ScreenLossObserver implements OnApplicationShutdown {
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private stopped = false;
  journal(write: () => Promise<void>) {
    let delay = 250;
    const attempt = async () => {
      if (this.stopped) return;
      try {
        await write();
      } catch {
        if (this.stopped) return;
        const timer = setTimeout(() => {
          this.timers.delete(timer);
          void attempt();
        }, delay);
        timer.unref();
        this.timers.add(timer);
        delay = Math.min(5000, delay * 2);
      }
    };
    void attempt();
  }
  onApplicationShutdown() {
    this.stopped = true;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }
}
