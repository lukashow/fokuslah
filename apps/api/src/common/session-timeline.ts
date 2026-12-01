import { SessionEventPayloadSchemas } from '@fokuslah/schemas';
import type {
  DistractionKind,
  DistractionSource,
  FocusSessionEventType,
  SessionTimelineEvent,
  TimerConfig,
} from '@fokuslah/shared';
import type { z } from 'zod';

type PhaseSecondsKey = 'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes';

const PHASE_SECONDS: Record<'FOCUS' | 'SHORT_BREAK' | 'LONG_BREAK', PhaseSecondsKey> = {
  FOCUS: 'focusMinutes',
  SHORT_BREAK: 'shortBreakMinutes',
  LONG_BREAK: 'longBreakMinutes',
};

export function plannedPhaseSeconds(
  config: TimerConfig,
  phase: keyof typeof PHASE_SECONDS,
): number {
  return config[PHASE_SECONDS[phase]] * 60;
}

export interface TimelineEventRow {
  type: FocusSessionEventType;
  occurredAt: Date;
  payload: unknown;
}

export interface TimelineDistractionRow {
  kind: DistractionKind;
  source: DistractionSource;
  startedAt: Date;
  endedAt: Date | null;
  endReason: string | null;
}

function parsePayload<T extends FocusSessionEventType>(
  type: T,
  payload: unknown,
): z.infer<(typeof SessionEventPayloadSchemas)[T]> {
  return SessionEventPayloadSchemas[type].parse(payload) as z.infer<
    (typeof SessionEventPayloadSchemas)[T]
  >;
}

/**
 * BR-PRD-10: the event log is the metric source of truth. `STARTED` carries no
 * planned length, so the snapshot timer supplies it; task changes carry the
 * current task (BR-PRD-11).
 *
 * Lives in `common/` so analytics can derive the same timeline without importing
 * the focus-sessions module (no module cycle).
 */
export function toTimeline(
  events: readonly TimelineEventRow[],
  config: TimerConfig,
  startedAt: Date,
): SessionTimelineEvent[] {
  return events.map((event) => {
    const at = Math.max(0, Math.floor((event.occurredAt.getTime() - startedAt.getTime()) / 1000));
    switch (event.type) {
      case 'STARTED': {
        const payload = parsePayload('STARTED', event.payload);
        return {
          type: event.type,
          at,
          taskId: payload.currentTaskId,
        };
      }
      case 'PHASE_STARTED': {
        const payload = parsePayload('PHASE_STARTED', event.payload);
        return {
          type: event.type,
          at,
          phase: payload.phase,
          plannedSeconds: plannedPhaseSeconds(config, payload.phase),
        };
      }
      case 'PHASE_EXTENDED': {
        const payload = parsePayload('PHASE_EXTENDED', event.payload);
        return { type: event.type, at, plannedSeconds: payload.minutes * 60 };
      }
      case 'TASKS_CHANGED': {
        const payload = parsePayload('TASKS_CHANGED', event.payload);
        return { type: event.type, at, taskId: payload.currentTaskId };
      }
      case 'CURRENT_TASK_CHANGED': {
        const payload = parsePayload('CURRENT_TASK_CHANGED', event.payload);
        return { type: event.type, at, taskId: payload.currentTaskId };
      }
      default:
        return { type: event.type, at };
    }
  });
}

export function toSessionDistractions(
  distractions: readonly TimelineDistractionRow[],
  startedAt: Date,
) {
  const start = startedAt.getTime();
  return distractions.map((event) => ({
    kind: event.kind,
    source: event.source,
    startedAt: Math.max(0, Math.floor((event.startedAt.getTime() - start) / 1000)),
    endedAt:
      event.endedAt === null
        ? null
        : Math.max(0, Math.floor((event.endedAt.getTime() - start) / 1000)),
    endReason: event.endReason,
  }));
}
