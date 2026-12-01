import { SESSION_TIMER_BOUNDS, TIMER_PRESETS } from '@fokuslah/shared';
import { z } from 'zod';

const B = SESSION_TIMER_BOUNDS;

/**
 * Timer configuration shared by focus sessions and user defaults (BR-SES-17).
 * `minFocusMinutes` is lowered only by the API's `E2E_SHORT_TIMERS` test build.
 */
export function createTimerConfigSchema(minFocusMinutes: number = B.focusMinutes.min) {
  return z.object({
    /** null = custom timer configuration. */
    preset: z.enum(TIMER_PRESETS).nullable(),
    focusMinutes: z.number().int().min(minFocusMinutes).max(B.focusMinutes.max),
    shortBreakMinutes: z.number().int().min(B.shortBreakMinutes.min).max(B.shortBreakMinutes.max),
    longBreakMinutes: z.number().int().min(B.longBreakMinutes.min).max(B.longBreakMinutes.max),
    cyclesBeforeLongBreak: z
      .number()
      .int()
      .min(B.cyclesBeforeLongBreak.min)
      .max(B.cyclesBeforeLongBreak.max),
    plannedCycles: z.number().int().min(B.plannedCycles.min).max(B.plannedCycles.max),
    autoStartBreaks: z.boolean(),
    autoStartFocus: z.boolean(),
  });
}

export const TimerConfigSchema = createTimerConfigSchema();

/**
 * Response-only variant that also accepts configurations persisted by the
 * `E2E_SHORT_TIMERS` test build (one-minute focus). Request validation keeps
 * the BR-SES-17 minimum through `TimerConfigSchema`.
 */
export const StoredTimerConfigSchema = createTimerConfigSchema(1);

export type TimerConfig = z.infer<typeof TimerConfigSchema>;
