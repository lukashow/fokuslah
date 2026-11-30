import { z } from 'zod';

/** `POST /users/me/deletion` (FR-USR-10). Verification only, not policy. */
export const RequestDeletionSchema = z.object({
  password: z.string().min(1).max(72),
});

export type RequestDeletionInput = z.infer<typeof RequestDeletionSchema>;
