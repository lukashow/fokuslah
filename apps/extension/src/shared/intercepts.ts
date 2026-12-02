import type { RecordInterceptsInput } from '@fokuslah/schemas';
import { INTERCEPT_DEDUPE_SECONDS, normalizeRegistrableDomain } from '@fokuslah/shared';

type Event = RecordInterceptsInput['events'][number];
const MAX_PENDING = 128; // A bounded best-effort RAM buffer, not offline browsing history.
/** One queue per signed-in installation/session. Call clear on scope change. Never persist. */
export function createInterceptQueue({ now, uuid }: { now: () => number; uuid: () => string }) {
  const pending = new Map<string, Event>();
  const recent = new Map<string, number>();
  let flight: Promise<void> | null = null;
  return {
    record(domain: string): boolean {
      if (normalizeRegistrableDomain(domain) !== domain) return false;
      const time = now();
      for (const [target, until] of recent) if (until <= time) recent.delete(target);
      if (recent.has(domain) || pending.size >= MAX_PENDING || recent.size >= MAX_PENDING)
        return false;
      const id = uuid();
      pending.set(id, {
        id,
        occurredAt: new Date(time).toISOString(),
        platform: 'WEB',
        target: domain,
      });
      recent.set(domain, time + INTERCEPT_DEDUPE_SECONDS * 1000);
      return true;
    },
    flush(send: (body: RecordInterceptsInput) => Promise<void>): Promise<void> {
      if (flight) return flight;
      const events = [...pending.values()];
      if (!events.length) return Promise.resolve();
      const job = Promise.resolve()
        .then(async () => {
          // A synchronous logout/clear between flush() and dispatch invalidates the whole batch.
          if (!events.every((event) => pending.get(event.id) === event)) return;
          await send({ events });
          for (const event of events) if (pending.get(event.id) === event) pending.delete(event.id);
        })
        .finally(() => {
          if (flight === job) flight = null;
        });
      flight = job;
      return job;
    },
    clear() {
      pending.clear();
      recent.clear();
      flight = null;
    },
  };
}
