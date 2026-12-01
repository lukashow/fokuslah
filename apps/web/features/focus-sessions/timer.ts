import type { FocusSessionState } from '@fokuslah/schemas';

/**
 * focus-sessions §8: the remaining time is always derived from the server state
 * plus a measured clock offset. A reload therefore shows the same remaining time
 * and a local counter never drifts away from the API.
 */
export interface TimerReadout {
  elapsedSeconds: number;
  remainingSeconds: number;
  /** 0–1 progress through the planned phase time. */
  progress: number;
}

type TimerState = Pick<
  FocusSessionState,
  'runState' | 'phasePlannedSeconds' | 'phaseElapsedSeconds' | 'runStateChangedAt'
>;

export function clockOffsetMs(serverTime: string, clientNowMs: number): number {
  const server = Date.parse(serverTime);
  if (Number.isNaN(server)) return 0;
  return server - clientNowMs;
}

/** Server time for a local clock reading. */
export function serverNowMs(offsetMs: number, clientNowMs: number): number {
  return clientNowMs + offsetMs;
}

export function readTimer(state: TimerState | undefined, nowMs: number): TimerReadout {
  if (!state) return { elapsedSeconds: 0, remainingSeconds: 0, progress: 0 };
  const changedAt = Date.parse(state.runStateChangedAt);
  const running = state.runState === 'RUNNING' && !Number.isNaN(changedAt);
  // `phaseElapsedSeconds` is the frozen elapsed time at `runStateChangedAt`.
  // While running, the time since that transition is added on the server clock.
  const extra = running ? Math.max(0, nowMs - changedAt) / 1000 : 0;
  const elapsed = state.phaseElapsedSeconds + extra;
  const remaining = Math.max(0, state.phasePlannedSeconds - elapsed);
  return {
    elapsedSeconds: Math.floor(elapsed),
    remainingSeconds: Math.ceil(remaining),
    progress:
      state.phasePlannedSeconds > 0
        ? Math.min(1, Math.max(0, 1 - remaining / state.phasePlannedSeconds))
        : 0,
  };
}

/** `mm:ss`, switching to `h:mm:ss` after one hour. Locale-independent on purpose. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}
