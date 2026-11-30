import { z } from 'zod';

export const GoalsSchema = z.object({
  daily: z.number().int().min(15).max(960).nullable(),
  weekly: z.number().int().min(60).max(6720).nullable(),
  monthly: z.number().int().min(60).max(28800).nullable(),
});

export type Goals = z.infer<typeof GoalsSchema>;

/** `PUT /users/me/goals` replaces all three targets; `null` deletes one. */
export const UpdateGoalsSchema = GoalsSchema;

export type UpdateGoalsInput = z.infer<typeof UpdateGoalsSchema>;
