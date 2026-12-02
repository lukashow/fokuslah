'use client';

import { useCallback, useRef } from 'react';
import type { DistractionSource, ViolationEndReason } from '@fokuslah/shared';
import { api } from '@/lib/api-client';

type DistractionEvent = {
  id: string;
  kind: 'VIOLATION';
  source: DistractionSource;
  startedAt: string;
  endedAt?: string | null;
  endReason?: ViolationEndReason | null;
};

type RetryEntry = {
  sessionId: string;
  events: DistractionEvent[];
  attempts: number;
};

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 2000;

export function useDistractionReporter(sessionId: string, connectionId?: string) {
  const pending = useRef<Map<string, DistractionEvent>>(new Map());
  const retryQueue = useRef<RetryEntry[]>([]);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const send = useCallback(
    async (events: DistractionEvent[]) => {
      try {
        await api.POST('/focus-sessions/{id}/distractions', {
          params: { path: { id: sessionId } },
          body: {
            ...(connectionId ? { connectionId } : {}),
            events: events.map((e) => ({
              id: e.id,
              kind: e.kind,
              source: e.source,
              startedAt: e.startedAt,
              ...(e.endedAt ? { endedAt: e.endedAt, endReason: e.endReason } : {}),
            })),
          },
        });
      } catch {
        retryQueue.current.push({ sessionId, events, attempts: 0 });
        scheduleRetry();
      }
    },
    [sessionId, connectionId],
  );

  const scheduleRetry = useCallback(() => {
    if (retryTimer.current) return;
    const next = retryQueue.current[0];
    if (!next) return;
    const delay = BASE_DELAY_MS * Math.pow(2, next.attempts);
    retryTimer.current = setTimeout(async () => {
      retryTimer.current = null;
      const entry = retryQueue.current.shift();
      if (!entry) return;
      try {
        await api.POST('/focus-sessions/{id}/distractions', {
          params: { path: { id: entry.sessionId } },
          body: {
            ...(connectionId ? { connectionId } : {}),
            events: entry.events.map((e) => ({
              id: e.id,
              kind: e.kind,
              source: e.source,
              startedAt: e.startedAt,
              ...(e.endedAt ? { endedAt: e.endedAt, endReason: e.endReason } : {}),
            })),
          },
        });
      } catch {
        if (entry.attempts < MAX_RETRIES) {
          retryQueue.current.unshift({ ...entry, attempts: entry.attempts + 1 });
        }
      }
      scheduleRetry();
    }, delay);
  }, [connectionId]);

  const reportStart = useCallback(
    (id: string, source: DistractionSource, startedAt: number) => {
      const event: DistractionEvent = {
        id,
        kind: 'VIOLATION',
        source,
        startedAt: new Date(startedAt).toISOString(),
      };
      pending.current.set(id, event);
      void send([event]);
    },
    [send],
  );

  const reportEnd = useCallback(
    (id: string, endedAt: number, endReason: ViolationEndReason) => {
      const existing = pending.current.get(id);
      if (!existing) return;
      const updated: DistractionEvent = {
        ...existing,
        endedAt: new Date(endedAt).toISOString(),
        endReason,
      };
      pending.current.set(id, updated);
      void send([updated]);
    },
    [send],
  );

  const flush = useCallback(() => {
    if (retryTimer.current) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
    const allEvents = [...pending.current.values()];
    if (allEvents.length > 0) {
      void send(allEvents);
    }
    pending.current.clear();
    retryQueue.current = [];
  }, [send]);

  return { reportStart, reportEnd, flush };
}
