import {
  SessionEventPayloadSchemas,
  type DistractionEventSchema,
  type FocusSessionListItemSchema,
  type FocusSessionStateSchema,
} from '@fokuslah/schemas';
import {
  computeSessionMetrics,
  type FocusSessionEventType,
  type SessionMetrics,
  type SessionState,
  type SessionTimelineEvent,
  type TimerConfig,
} from '@fokuslah/shared';
import type { z } from 'zod';
import type {
  DistractionRow,
  FocusSessionEventRow,
  FocusSessionRow,
  FocusSessionTaskRow,
} from './focus-sessions.repository';

type FocusSessionStateInput = z.input<typeof FocusSessionStateSchema>;
type FocusSessionListInput = z.input<typeof FocusSessionListItemSchema>;
type DistractionEventInput = z.input<typeof DistractionEventSchema>;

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

/** The persisted state columns as the pure state machine expects them. */
export function toSessionState(row: FocusSessionRow, taskIds: string[]): SessionState {
  const base = plannedPhaseSeconds(row.timerConfig, row.currentPhase);
  return {
    status: row.status,
    currentPhase: row.currentPhase,
    currentCycle: row.currentCycle,
    runState: row.runState,
    pauseReason: row.pauseReason,
    phaseStartedAt: row.phaseStartedAt.getTime(),
    phasePlannedSeconds: row.phasePlannedSeconds,
    phaseElapsedSeconds: row.phaseElapsedSeconds,
    runStateChangedAt: row.runStateChangedAt.getTime(),
    timerConfig: row.timerConfig,
    endReason: row.endReason,
    taskIds,
    currentTaskId: row.currentTaskId,
    // BR-SES-06: only the extension applied to the current phase counts toward the cap.
    phaseExtensionSeconds: Math.max(0, row.phasePlannedSeconds - base),
  };
}

export function activeTaskIds(tasks: FocusSessionTaskRow[]): string[] {
  return tasks
    .filter((task) => task.removedAt === null && task.taskId !== null)
    .map((task) => task.taskId)
    .filter((id): id is string => id !== null);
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
 */
export function toTimeline(
  events: FocusSessionEventRow[],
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

export function toSessionDistractions(distractions: DistractionRow[], startedAt: Date) {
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

export function buildMetrics(
  row: FocusSessionRow,
  events: FocusSessionEventRow[],
  distractions: DistractionRow[],
  now: Date,
): SessionMetrics {
  const end = row.endedAt ?? now;
  const seconds = Math.max(0, Math.floor((end.getTime() - row.startedAt.getTime()) / 1000));
  return computeSessionMetrics(
    toTimeline(events, row.timerConfig, row.startedAt),
    toSessionDistractions(distractions, row.startedAt),
    seconds,
  );
}

export function toFocusSessionState(
  row: FocusSessionRow,
  tasks: FocusSessionTaskRow[],
  metrics: SessionMetrics,
  options: { now: Date; connectionId?: string },
): FocusSessionStateInput {
  const selected = tasks.filter(
    (task): task is FocusSessionTaskRow & { taskId: string } => task.taskId !== null,
  );
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    intendedActivity: row.intendedActivity,
    tasks: selected.map((task) => ({
      taskId: task.taskId,
      title: task.taskTitleSnapshot,
      largeTaskId: null,
      isCurrent: task.taskId === row.currentTaskId,
      removed: task.removedAt !== null,
    })),
    currentTaskId: row.currentTaskId,
    taskBlockId: row.taskBlockId,
    status: row.status,
    currentPhase: row.currentPhase,
    currentCycle: row.currentCycle,
    plannedCycles: row.timerConfig.plannedCycles,
    runState: row.runState,
    pauseReason: row.pauseReason,
    phaseStartedAt: row.phaseStartedAt,
    phasePlannedSeconds: row.phasePlannedSeconds,
    phaseElapsedSeconds: row.phaseElapsedSeconds,
    runStateChangedAt: row.runStateChangedAt,
    timerConfig: row.timerConfig,
    monitoringConfig: row.monitoringConfig,
    isMonitored: row.isMonitored,
    calibrationProfileId: row.calibrationProfileId,
    hostConnected: row.status === 'ACTIVE' && row.hostConnectionId !== null,
    isHost:
      row.status === 'ACTIVE' &&
      options.connectionId !== undefined &&
      options.connectionId === row.hostConnectionId,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    endReason: row.endReason,
    liveMetrics: metrics,
    serverTime: options.now,
  };
}

export function toDistractionEvent(row: DistractionRow): DistractionEventInput {
  return {
    id: row.id,
    kind: row.kind,
    source: row.source,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    endReason: row.endReason,
    category: row.category,
    target: row.target,
    platform: row.platform,
  };
}

export function toListItem(row: FocusSessionRow): FocusSessionListInput {
  const metrics = row.metrics;
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    status: row.status,
    currentCycle: row.currentCycle,
    plannedCycles: row.timerConfig.plannedCycles,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    endReason: row.endReason,
    isMonitored: row.isMonitored,
    plannedFocusSeconds: metrics?.plannedFocusSeconds ?? 0,
    focusSeconds: metrics?.focusSeconds ?? 0,
    productiveSeconds: metrics?.productiveSeconds ?? 0,
    productivityPercent: metrics?.productivityPercent ?? null,
    violationCount: metrics?.violationCount ?? 0,
  };
}
