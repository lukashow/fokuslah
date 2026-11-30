import { z } from 'zod';
import { EmailSchema } from '../common/email.schema';

/** `POST /auth/login` (FR-AUTH-06). Verification only, not policy. */
export const LoginSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(72),
});

export type LoginInput = z.infer<typeof LoginSchema>;
