import { z } from 'zod';

/** Password policy (FR-AUTH-01): 8–72 chars, at least one letter and one digit. */
export const PasswordSchema = z
  .string()
  .min(8)
  .max(72)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a digit');

export type Password = z.infer<typeof PasswordSchema>;
