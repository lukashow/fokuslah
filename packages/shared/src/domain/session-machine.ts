import {
  ADVANCE_TOLERANCE_SECONDS,
  SESSION_ABORT_RATIO,
  SESSION_EXTEND_OPTIONS_MINUTES,
  SESSION_MAX_EXTENSION_MINUTES,
} from '../constants/limits';
import type {
  FocusSessionEventType,
  PauseReason,
  RunState,
  SessionEndReason,
  SessionPhase,
  SessionStatus,
  TimerPreset,
} from '../enums';

export interface TimerConfig {
  preset: TimerPreset | null;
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
  phaseStartedAt: number;
  phasePlannedSeconds: number;
  phaseElapsedSeconds: number;
  runStateChangedAt: number;
  timerConfig: TimerConfig;
  endReason: SessionEndReason | null;
  taskIds: string[];
  currentTaskId: string | null;
  /** Total extension applied to the current focus phase (BR-SES-06). */
  phaseExtensionSeconds: number;
}

export type SessionCommand =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'extension-disconnected' }
  | { type: 'resume'; afterScreenPrivacyPause?: true }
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
  events: FocusSessionEventType[];
}

export const SESSION_PHASE_LIMITS = {
  FOCUS: 180,
  SHORT_BREAK: 30,
  LONG_BREAK: 60,
} as const;

export const SESSION_MAX_EXTENSION_SECONDS = SESSION_MAX_EXTENSION_MINUTES * 60;

export class SessionTransitionError extends Error {
  constructor(
    readonly code:
      | 'SESSION_INVALID_TRANSITION'
      | 'SESSION_PHASE_NOT_DUE'
      | 'SESSION_EXTENSION_LIMIT'
      | 'SESSION_TASK_LIMIT'
      | 'SESSION_TASK_INVALID',
  ) {
    super(code);
    this.name = 'SessionTransitionError';
  }
}

function phaseSeconds(config: TimerConfig, phase: SessionPhase): number {
  switch (phase) {
    case 'FOCUS':
      return config.focusMinutes * 60;
    case 'SHORT_BREAK':
      return config.shortBreakMinutes * 60;
    case 'LONG_BREAK':
      return config.longBreakMinutes * 60;
  }
}

/** §3.1: remaining seconds of the current phase, identical on every client. */
export function getPhaseRemainingSeconds(state: SessionState, now: number): number {
  // §3.1/V3: only RUNNING advances the countdown. Auto-paused time still counts
  // as focus time (BR-PRD-02) but freezes the remaining time.
  const running = state.runState === 'RUNNING' ? (now - state.runStateChangedAt) / 1000 : 0;
  const elapsed = state.phaseElapsedSeconds + running;
  return Math.max(0, state.phasePlannedSeconds - elapsed);
}

function elapsedSeconds(state: SessionState, now: number): number {
  const running = state.runState === 'RUNNING' ? (now - state.runStateChangedAt) / 1000 : 0;
  return state.phaseElapsedSeconds + running;
}

function freezeElapsed(state: SessionState, now: number): number {
  return Math.floor(Math.min(state.phasePlannedSeconds, Math.max(0, elapsedSeconds(state, now))));
}

/** BR-SES-12: completion ratio decides COMPLETED vs ABORTED on a user stop. */
export function completionRatio(state: SessionState, now: number): number {
  const focusSeconds = state.timerConfig.focusMinutes * 60;
  // In a break, the focus phase for this cycle is already complete (BR-SES-12).
  const completedPhases =
    state.currentPhase === 'FOCUS' ? state.currentCycle - 1 : state.currentCycle;
  const current =
    state.currentPhase === 'FOCUS'
      ? Math.min(state.phasePlannedSeconds, elapsedSeconds(state, now))
      : 0;
  const planned = state.timerConfig.plannedCycles * focusSeconds + state.phaseExtensionSeconds;
  return planned === 0 ? 0 : Math.min(1, (completedPhases * focusSeconds + current) / planned);
}

function withPhase(
  state: SessionState,
  phase: SessionPhase,
  now: number,
  runState: RunState,
  pauseReason: PauseReason | null,
): SessionState {
  return {
    ...state,
    currentPhase: phase,
    currentCycle: phase === 'FOCUS' ? state.currentCycle : state.currentCycle,
    runState,
    pauseReason,
    phaseStartedAt: now,
    phasePlannedSeconds: phaseSeconds(state.timerConfig, phase),
    phaseElapsedSeconds: 0,
    runStateChangedAt: now,
    phaseExtensionSeconds: 0,
  };
}

/**
 * BR-SES-02…12: the pure focus-session state machine.
 * `now` is epoch milliseconds. Illegal commands throw `SessionTransitionError`.
 */
export function transitionSession(
  state: SessionState,
  command: SessionCommand,
  now: number,
): SessionTransition {
  const active = state.status === 'ACTIVE';
  const fail = (code: SessionTransitionError['code']): never => {
    throw new SessionTransitionError(code);
  };

  // BR-SCR-11: connectivity alone cannot restart the countdown or cross a
  // phase boundary. Explicit resume has a further server-side readiness gate.
  if (
    state.pauseReason === 'EXTENSION_DISCONNECTED' &&
    (command.type === 'start' || command.type === 'skip-break' || command.type === 'advance')
  ) {
    fail('SESSION_INVALID_TRANSITION');
  }
  switch (command.type) {
    case 'start': {
      if (state.status !== 'ACTIVE' || state.runState !== 'PAUSED')
        fail('SESSION_INVALID_TRANSITION');
      return {
        state: withPhase(
          { ...state, status: 'ACTIVE', currentCycle: 1, endReason: null },
          'FOCUS',
          now,
          'RUNNING',
          null,
        ),
        events: ['STARTED', 'PHASE_STARTED'],
      };
    }
    case 'extension-disconnected':
    case 'pause': {
      if (command.type === 'extension-disconnected' && (!active || state.runState === 'PAUSED'))
        return { state, events: [] };
      if (!active || state.runState === 'PAUSED') fail('SESSION_INVALID_TRANSITION');
      return {
        state: {
          ...state,
          runState: 'PAUSED',
          pauseReason:
            command.type === 'extension-disconnected' ? 'EXTENSION_DISCONNECTED' : 'USER',
          phaseElapsedSeconds: freezeElapsed(state, now),
          runStateChangedAt: now,
        },
        events: ['PAUSED'],
      };
    }
    case 'resume': {
      const authorizedScreenRecovery =
        command.afterScreenPrivacyPause && state.runState === 'AUTO_PAUSED';
      if (!active || (state.runState !== 'PAUSED' && !authorizedScreenRecovery))
        fail('SESSION_INVALID_TRANSITION');
      const boundary = state.pauseReason === 'PHASE_BOUNDARY';
      return {
        state: {
          ...state,
          runState: 'RUNNING',
          pauseReason: null,
          phaseStartedAt: boundary ? now : state.phaseStartedAt,
          phaseElapsedSeconds: boundary ? 0 : state.phaseElapsedSeconds,
          runStateChangedAt: now,
        },
        events: boundary ? ['RESUMED', 'PHASE_STARTED'] : ['RESUMED'],
      };
    }
    case 'auto-pause': {
      if (!active || state.currentPhase !== 'FOCUS' || state.runState !== 'RUNNING') {
        fail('SESSION_INVALID_TRANSITION');
      }
      return {
        state: {
          ...state,
          runState: 'AUTO_PAUSED',
          // Freeze the countdown at the transition (§3.1) while the focus interval
          // keeps accruing auto-paused time (BR-PRD-02).
          phaseElapsedSeconds: freezeElapsed(state, now),
          runStateChangedAt: now,
        },
        events: ['AUTO_PAUSED'],
      };
    }
    case 'auto-resume': {
      if (!active || state.runState !== 'AUTO_PAUSED') fail('SESSION_INVALID_TRANSITION');
      return {
        state: {
          ...state,
          runState: 'RUNNING',
          phaseElapsedSeconds: freezeElapsed(state, now),
          runStateChangedAt: now,
        },
        events: ['AUTO_RESUMED'],
      };
    }
    case 'extend': {
      if (!active || state.currentPhase !== 'FOCUS') fail('SESSION_INVALID_TRANSITION');
      if (!(SESSION_EXTEND_OPTIONS_MINUTES as readonly number[]).includes(command.minutes)) {
        fail('SESSION_INVALID_TRANSITION');
      }
      const seconds = command.minutes * 60;
      if (state.phaseExtensionSeconds + seconds > SESSION_MAX_EXTENSION_SECONDS) {
        fail('SESSION_EXTENSION_LIMIT');
      }
      return {
        state: {
          ...state,
          phasePlannedSeconds: state.phasePlannedSeconds + seconds,
          phaseExtensionSeconds: state.phaseExtensionSeconds + seconds,
        },
        events: ['PHASE_EXTENDED'],
      };
    }
    case 'skip-break': {
      if (!active || state.currentPhase === 'FOCUS') fail('SESSION_INVALID_TRANSITION');
      const next = withPhase(
        { ...state, currentCycle: state.currentCycle + 1 },
        'FOCUS',
        now,
        'RUNNING',
        null,
      );
      return { state: next, events: ['BREAK_SKIPPED', 'PHASE_STARTED'] };
    }
    case 'advance': {
      if (!active) fail('SESSION_INVALID_TRANSITION');
      if (getPhaseRemainingSeconds(state, now) > ADVANCE_TOLERANCE_SECONDS)
        fail('SESSION_PHASE_NOT_DUE');
      if (state.currentPhase === 'FOCUS') {
        if (state.currentCycle >= state.timerConfig.plannedCycles) {
          return {
            state: {
              ...state,
              status: 'COMPLETED',
              endReason: 'PLANNED_CYCLES_DONE',
              runState: 'PAUSED',
              pauseReason: 'PHASE_BOUNDARY',
              phaseElapsedSeconds: freezeElapsed(state, now),
              runStateChangedAt: now,
            },
            events: ['ENDED'],
          };
        }
        const long =
          state.currentCycle % state.timerConfig.cyclesBeforeLongBreak === 0
            ? 'LONG_BREAK'
            : 'SHORT_BREAK';
        const run: RunState = state.timerConfig.autoStartBreaks ? 'RUNNING' : 'PAUSED';
        return {
          state: withPhase(state, long, now, run, run === 'PAUSED' ? 'PHASE_BOUNDARY' : null),
          events: ['PHASE_STARTED'],
        };
      }
      const focus: RunState = state.timerConfig.autoStartFocus ? 'RUNNING' : 'PAUSED';
      return {
        state: withPhase(
          { ...state, currentCycle: state.currentCycle + 1 },
          'FOCUS',
          now,
          focus,
          focus === 'PAUSED' ? 'PHASE_BOUNDARY' : null,
        ),
        events: ['PHASE_STARTED'],
      };
    }
    case 'end': {
      if (!active) fail('SESSION_INVALID_TRANSITION');
      const completed = completionRatio(state, now) >= SESSION_ABORT_RATIO;
      return {
        state: {
          ...state,
          status: completed ? 'COMPLETED' : 'ABORTED',
          endReason: 'USER_STOPPED',
          runState: 'PAUSED',
          // The DB invariant pairs PAUSED with a reason; the session is over.
          pauseReason: 'USER',
          phaseElapsedSeconds: freezeElapsed(state, now),
          runStateChangedAt: now,
        },
        events: ['ENDED'],
      };
    }
    case 'claim-host':
      if (!active) fail('SESSION_INVALID_TRANSITION');
      return { state, events: ['HOST_CHANGED'] };
    case 'set-tasks': {
      if (!active) fail('SESSION_INVALID_TRANSITION');
      if (command.taskIds.length > 5) fail('SESSION_TASK_LIMIT');
      if (
        command.taskIds.length > 0 &&
        (!command.currentTaskId || !command.taskIds.includes(command.currentTaskId))
      ) {
        fail('SESSION_TASK_INVALID');
      }
      if (command.taskIds.length === 0 && command.currentTaskId !== null)
        fail('SESSION_TASK_INVALID');
      const events: FocusSessionEventType[] = ['TASKS_CHANGED'];
      if (command.currentTaskId !== state.currentTaskId) events.push('CURRENT_TASK_CHANGED');
      return {
        state: {
          ...state,
          taskIds: [...command.taskIds],
          currentTaskId: command.currentTaskId,
        },
        events,
      };
    }
    case 'set-current-task': {
      if (!active) fail('SESSION_INVALID_TRANSITION');
      if (!state.taskIds.includes(command.taskId)) fail('SESSION_TASK_INVALID');
      return {
        state: { ...state, currentTaskId: command.taskId },
        events: ['CURRENT_TASK_CHANGED'],
      };
    }
  }
}
