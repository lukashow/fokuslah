import type {
  DistractionKind,
  DistractionSource,
  FocusSessionEventType,
  SessionPhase,
} from '../enums';

/** One focus-session event on the session timeline. Times are seconds from session start. */
export interface SessionTimelineEvent {
  type: FocusSessionEventType;
  at: number;
  /** Current task after this event (STARTED / TASKS_CHANGED / CURRENT_TASK_CHANGED). */
  taskId?: string | null;
  /** PHASE_STARTED / PHASE_EXTENDED only. */
  phase?: SessionPhase;
  /** Length planned by this event: a phase's length, or an extension's minutes. */
  plannedSeconds?: number;
}

/** A violation or intercept interval (seconds from session start). */
export interface SessionDistraction {
  kind: DistractionKind;
  source: DistractionSource;
  startedAt: number;
  endedAt: number | null;
  endReason?: string | null;
}

export interface TaskMetrics {
  taskId: string;
  focusSeconds: number;
  productiveSeconds: number;
}

export interface SessionMetrics {
  totalSeconds: number;
  plannedFocusSeconds: number;
  focusSeconds: number;
  breakSeconds: number;
  pausedSeconds: number;
  violationSeconds: number;
  productiveSeconds: number;
  productivityPercent: number | null;
  violationCount: number;
  recoveryCount: number;
  interceptCount: number;
  timeToFirstViolationSeconds: number | null;
  perTask: TaskMetrics[];
}

export interface SessionInterval {
  start: number;
  end: number;
  taskId: string | null;
}

/** Derived intervals (seconds from session start) shared by metrics and analytics. */
export interface SessionIntervals {
  end: number;
  plannedFocusSeconds: number;
  focus: SessionInterval[];
  breaks: SessionInterval[];
  pauses: SessionInterval[];
  /** BR-PRD-03: union of violation intervals clipped to focus intervals. */
  violations: SessionInterval[];
}

function mergeIntervals(intervals: readonly SessionInterval[]): SessionInterval[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: SessionInterval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

function total(intervals: readonly SessionInterval[]): number {
  return intervals.reduce((sum, interval) => sum + Math.max(0, interval.end - interval.start), 0);
}

/** BR-PRD-03: union of violation intervals clipped to the focus intervals. */
function violationIntervals(
  distractions: readonly SessionDistraction[],
  focus: readonly SessionInterval[],
  end: number,
): SessionInterval[] {
  const union = mergeIntervals(
    distractions
      .filter((item) => item.kind === 'VIOLATION')
      .map((item) => ({ start: item.startedAt, end: item.endedAt ?? end, taskId: null })),
  );
  const clipped: SessionInterval[] = [];
  for (const violation of union) {
    for (const interval of focus) {
      const start = Math.max(violation.start, interval.start);
      const stopped = Math.min(violation.end, interval.end);
      if (stopped > start) clipped.push({ start, end: stopped, taskId: null });
    }
  }
  return mergeIntervals(clipped);
}

/**
 * BR-PRD-01/02/03: derives focus, break, pause and violation intervals from the
 * event log. Shared so analytics can distribute real intervals into hour buckets
 * instead of fabricating them from totals.
 */
export function computeSessionIntervals(
  events: readonly SessionTimelineEvent[],
  distractions: readonly SessionDistraction[],
  now: number,
  plannedFocusSecondsBase = 0,
): SessionIntervals {
  const ordered = [...events].sort((a, b) => a.at - b.at);
  const endedAt = ordered.find((event) => event.type === 'ENDED')?.at;
  const end = Math.max(0, Math.min(endedAt ?? now, now));

  let phase: SessionPhase = 'FOCUS';
  let runState: 'RUNNING' | 'PAUSED' | 'AUTO_PAUSED' = 'RUNNING';
  let focusOpenAt: number | null = null;
  let breakOpenAt: number | null = null;
  let pausedOpenAt: number | null = null;
  let currentTask: string | null = null;
  let startedFocusSeconds = 0;
  let extensionSeconds = 0;
  const focus: SessionInterval[] = [];
  const breaks: SessionInterval[] = [];
  const pauses: SessionInterval[] = [];

  const closeFocus = (at: number) => {
    if (focusOpenAt !== null && at > focusOpenAt) {
      focus.push({ start: focusOpenAt, end: at, taskId: currentTask });
    }
    focusOpenAt = null;
  };
  const closeBreak = (at: number) => {
    if (breakOpenAt !== null && at > breakOpenAt) {
      breaks.push({ start: breakOpenAt, end: at, taskId: null });
    }
    breakOpenAt = null;
  };
  const closePause = (at: number) => {
    if (pausedOpenAt !== null && at > pausedOpenAt) {
      pauses.push({ start: pausedOpenAt, end: at, taskId: null });
    }
    pausedOpenAt = null;
  };

  for (const event of ordered) {
    const at = Math.max(0, Math.min(event.at, end));
    switch (event.type) {
      case 'STARTED':
        currentTask = event.taskId ?? null;
        phase = 'FOCUS';
        runState = 'RUNNING';
        startedFocusSeconds += event.plannedSeconds ?? 0;
        focusOpenAt ??= at;
        break;
      case 'PHASE_STARTED':
        closeFocus(at);
        closeBreak(at);
        phase = event.phase ?? 'FOCUS';
        if (phase === 'FOCUS') startedFocusSeconds += event.plannedSeconds ?? 0;
        if (runState === 'RUNNING') {
          if (phase === 'FOCUS') focusOpenAt = at;
          else breakOpenAt = at;
        }
        break;
      case 'PHASE_EXTENDED':
        // BR-PRD-07: extensions of started focus phases add to the plan.
        if (phase === 'FOCUS') extensionSeconds += event.plannedSeconds ?? 0;
        break;
      case 'PAUSED':
        closeFocus(at);
        closeBreak(at);
        runState = 'PAUSED';
        pausedOpenAt = at;
        break;
      case 'RESUMED':
        closePause(at);
        runState = 'RUNNING';
        if (phase === 'FOCUS') focusOpenAt = at;
        else breakOpenAt = at;
        break;
      case 'AUTO_PAUSED':
        runState = 'AUTO_PAUSED'; // auto-paused time stays focus time (BR-PRD-02)
        break;
      case 'AUTO_RESUMED':
        runState = 'RUNNING';
        break;
      case 'BREAK_SKIPPED':
        closeBreak(at);
        phase = 'FOCUS';
        runState = 'RUNNING';
        focusOpenAt ??= at;
        break;
      case 'TASKS_CHANGED':
      case 'CURRENT_TASK_CHANGED':
        closeFocus(at);
        // An explicit null means the removed task stops accruing time (BR-PRD-11).
        currentTask = event.taskId === undefined ? currentTask : event.taskId;
        if (phase === 'FOCUS' && runState !== 'PAUSED') focusOpenAt = at;
        break;
      case 'ENDED':
        closeFocus(at);
        closeBreak(at);
        closePause(at);
        break;
      default:
        break;
    }
  }
  closeFocus(end);
  closeBreak(end);
  closePause(end);

  return {
    end,
    // BR-PRD-07: planned lengths of the started phases, the not-yet-started
    // remaining cycles (`plannedFocusSecondsBase`) and every focus extension.
    plannedFocusSeconds: Math.max(startedFocusSeconds, plannedFocusSecondsBase) + extensionSeconds,
    focus,
    breaks,
    pauses,
    violations: violationIntervals(distractions, focus, end),
  };
}

/**
 * BR-PRD-10: the single authoritative productivity calculation, shared by API
 * and web. Times are seconds from session start; `now` yields live values.
 */
export function computeSessionMetrics(
  events: readonly SessionTimelineEvent[],
  distractions: readonly SessionDistraction[],
  now: number,
  plannedFocusSecondsBase = 0,
): SessionMetrics {
  const intervals = computeSessionIntervals(events, distractions, now, plannedFocusSecondsBase);
  const { end, focus, violations } = intervals;

  const focusSeconds = total(focus);
  const violationSeconds = total(violations);
  const productiveSeconds = Math.max(0, focusSeconds - violationSeconds);

  const taskIds = [
    ...new Set(focus.map((interval) => interval.taskId).filter((id): id is string => Boolean(id))),
  ];
  const perTask: TaskMetrics[] = taskIds.map((taskId) => {
    const taskIntervals = focus.filter((interval) => interval.taskId === taskId);
    const taskFocus = total(taskIntervals);
    const taskViolation = violations.reduce(
      (sum, violation) =>
        sum +
        taskIntervals.reduce(
          (inner, interval) =>
            inner +
            Math.max(
              0,
              Math.min(interval.end, violation.end) - Math.max(interval.start, violation.start),
            ),
          0,
        ),
      0,
    );
    return {
      taskId,
      focusSeconds: taskFocus,
      productiveSeconds: Math.max(0, taskFocus - taskViolation),
    };
  });

  const violationEvents = distractions.filter((item) => item.kind === 'VIOLATION');
  const firstViolation = violationEvents.map((item) => item.startedAt).sort((a, b) => a - b)[0];
  const focusBefore = (until: number) =>
    total(
      focus
        .filter((interval) => interval.start < until)
        .map((interval) => ({ ...interval, end: Math.min(interval.end, until) })),
    );

  return {
    totalSeconds: end,
    plannedFocusSeconds:
      intervals.plannedFocusSeconds > 0 ? intervals.plannedFocusSeconds : focusSeconds,
    focusSeconds,
    breakSeconds: total(intervals.breaks),
    pausedSeconds: total(intervals.pauses),
    violationSeconds,
    productiveSeconds,
    productivityPercent:
      focusSeconds === 0 ? null : Math.round((productiveSeconds / focusSeconds) * 1000) / 10,
    violationCount: violationEvents.length,
    recoveryCount: violationEvents.filter(
      (item) => item.endReason === 'RECOVERED' || item.endReason === 'ACKNOWLEDGED',
    ).length,
    interceptCount: distractions.filter((item) => item.kind === 'INTERCEPT').length,
    timeToFirstViolationSeconds: firstViolation === undefined ? null : focusBefore(firstViolation),
    perTask,
  };
}
