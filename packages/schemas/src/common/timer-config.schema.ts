import { SESSION_TIMER_BOUNDS, TIMER_PRESETS } from '@fokuslah/shared';
import { z } from 'zod';

const B = SESSION_TIMER_BOUNDS;

/** Timer configuration shared by focus sessions and user defaults (BR-SES-17). */
export const TimerConfigSchema = z.object({
  /** null = custom timer configuration. */
  preset: z.enum(TIMER_PRESETS).nullable(),
  focusMinutes: z.number().int().min(B.focusMinutes.min).max(B.focusMinutes.max),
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

export type TimerConfig = z.infer<typeof TimerConfigSchema>;
