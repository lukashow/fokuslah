import { z } from 'zod';
import { PasswordSchema } from '../common/password.schema';

/** `POST /users/me/password` (FR-USR-09). */
export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(72),
    newPassword: PasswordSchema,
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: 'The new password must differ from the current one',
    path: ['newPassword'],
  });

export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;
