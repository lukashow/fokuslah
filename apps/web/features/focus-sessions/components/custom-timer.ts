import { APP_ROUTES, SESSION_TIMER_BOUNDS } from '@fokuslah/shared';

/** Shape of the `?timer=custom&…` query the dashboard dialog sends to /focus. */
export interface CustomTimerQuery {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  plannedCycles: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Read the four custom timer values from /focus query params, null when absent. */
export function readCustomTimerQuery(params: URLSearchParams): CustomTimerQuery | null {
  if (params.get('timer') !== 'custom') return null;
  const values = {
    focusMinutes: Number(params.get('focus')),
    shortBreakMinutes: Number(params.get('short')),
    longBreakMinutes: Number(params.get('long')),
    plannedCycles: Number(params.get('cycles')),
  };
  if (Object.values(values).some((value) => !Number.isInteger(value))) return null;
  return {
    focusMinutes: clamp(values.focusMinutes, SESSION_TIMER_BOUNDS.focusMinutes.min, SESSION_TIMER_BOUNDS.focusMinutes.max),
    shortBreakMinutes: clamp(
      values.shortBreakMinutes,
      SESSION_TIMER_BOUNDS.shortBreakMinutes.min,
      SESSION_TIMER_BOUNDS.shortBreakMinutes.max,
    ),
    longBreakMinutes: clamp(
      values.longBreakMinutes,
      SESSION_TIMER_BOUNDS.longBreakMinutes.min,
      SESSION_TIMER_BOUNDS.longBreakMinutes.max,
    ),
    plannedCycles: clamp(
      values.plannedCycles,
      SESSION_TIMER_BOUNDS.plannedCycles.min,
      SESSION_TIMER_BOUNDS.plannedCycles.max,
    ),
  };
}

/** Build the /focus deep link carrying the dialog's custom timer values. */
export function buildCustomTimerHref(query: CustomTimerQuery): string {
  const params = new URLSearchParams({
    timer: 'custom',
    focus: String(query.focusMinutes),
    short: String(query.shortBreakMinutes),
    long: String(query.longBreakMinutes),
    cycles: String(query.plannedCycles),
  });
  return `${APP_ROUTES.FOCUS}?${params.toString()}`;
}
