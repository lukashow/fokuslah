import { z } from 'zod';
import { PasswordSchema } from '../common/password.schema';

export const ResetPasswordSchema = z.object({
  token: z.string().min(1),
  password: PasswordSchema,
});

export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;
