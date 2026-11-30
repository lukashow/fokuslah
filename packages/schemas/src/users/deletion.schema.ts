import { z } from 'zod';
import { PasswordSchema } from '../common/password.schema';

/** `POST /users/me/deletion` (FR-USR-10). */
export const RequestDeletionSchema = z.object({
  password: PasswordSchema,
});

export type RequestDeletionInput = z.infer<typeof RequestDeletionSchema>;
