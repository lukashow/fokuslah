import { GOAL_TARGET_MINUTE_BOUNDS as bounds } from '@fokuslah/shared';
import { z } from 'zod';

export const GoalsSchema = z.object({
  daily: z.number().int().min(bounds.DAILY.min).max(bounds.DAILY.max).nullable(),
  weekly: z.number().int().min(bounds.WEEKLY.min).max(bounds.WEEKLY.max).nullable(),
  monthly: z.number().int().min(bounds.MONTHLY.min).max(bounds.MONTHLY.max).nullable(),
});

export type Goals = z.infer<typeof GoalsSchema>;

/** `PUT /users/me/goals` replaces all three targets; `null` deletes one. */
export const UpdateGoalsSchema = GoalsSchema;

export type UpdateGoalsInput = z.infer<typeof UpdateGoalsSchema>;
