import type { DistractionKind, DistractionSource, FocusSessionEventType } from '../enums';

/** One focus-session event on the session timeline. Times are seconds from session start. */
export interface SessionTimelineEvent {
  type: FocusSessionEventType;
  at: number;
  taskId?: string | null;
}

/** A violation or intercept interval on the session timeline (seconds from session start). */
export interface SessionDistraction {
  kind: DistractionKind;
  source: DistractionSource;
  startedAt: number;
  endedAt: number | null;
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

/**
 * BR-PRD-10: the single authoritative productivity calculation, shared by API
 * and web. Implemented in M2 (with the test vectors in feature-rules §2.1).
 */
export function computeSessionMetrics(
  _events: readonly SessionTimelineEvent[],
  _distractions: readonly SessionDistraction[],
  _now: number,
): SessionMetrics {
  throw new Error('computeSessionMetrics is implemented in M2');
}
