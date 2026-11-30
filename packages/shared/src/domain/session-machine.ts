import type {
  PauseReason,
  RunState,
  SessionEndReason,
  SessionPhase,
  SessionStatus,
  TimerPreset,
} from '../enums';

export interface TimerConfig {
  preset: TimerPreset;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  plannedCycles: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
}

export interface SessionState {
  status: SessionStatus;
  currentPhase: SessionPhase;
  currentCycle: number;
  runState: RunState;
  pauseReason: PauseReason | null;
  phasePlannedSeconds: number;
  phaseElapsedSeconds: number;
  runStateChangedAt: number;
  timerConfig: TimerConfig;
  endReason: SessionEndReason | null;
}

export type SessionCommand =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'auto-pause'; violationId: string }
  | { type: 'auto-resume' }
  | { type: 'extend'; minutes: number }
  | { type: 'skip-break' }
  | { type: 'advance' }
  | { type: 'end'; abortReasonText?: string }
  | { type: 'claim-host' }
  | { type: 'set-tasks'; taskIds: string[]; currentTaskId: string | null }
  | { type: 'set-current-task'; taskId: string };

export interface SessionTransition {
  state: SessionState;
  events: SessionCommand['type'][];
}

/**
 * BR-SES-01…12: the pure focus-session state machine. Implemented in M2.
 * `now` is epoch milliseconds.
 */
export function transitionSession(
  _state: SessionState,
  _command: SessionCommand,
  _now: number,
): SessionTransition {
  throw new Error('transitionSession is implemented in M2');
}

/** BR-SES-01: remaining seconds of the current phase, identical on every client. */
export function getPhaseRemainingSeconds(_state: SessionState, _now: number): number {
  throw new Error('getPhaseRemainingSeconds is implemented in M2');
}
