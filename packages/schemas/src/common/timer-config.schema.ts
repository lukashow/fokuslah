import { TIMER_PRESETS } from '@fokuslah/shared';
import { z } from 'zod';

/** Timer configuration shared by focus sessions and user defaults (BR-SES-17). */
export const TimerConfigSchema = z.object({
  preset: z.enum(TIMER_PRESETS),
  focusMinutes: z.number().int().min(5).max(180),
  shortBreakMinutes: z.number().int().min(1).max(30),
  longBreakMinutes: z.number().int().min(5).max(60),
  cyclesBeforeLongBreak: z.number().int().min(2).max(8),
  plannedCycles: z.number().int().min(1).max(12),
  autoStartBreaks: z.boolean(),
  autoStartFocus: z.boolean(),
});

export type TimerConfig = z.infer<typeof TimerConfigSchema>;
