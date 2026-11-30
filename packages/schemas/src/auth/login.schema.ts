import { z } from 'zod';
import { EmailSchema } from '../common/email.schema';
import { PasswordSchema } from '../common/password.schema';

/** `POST /auth/login` (FR-AUTH-06). */
export const LoginSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
});

export type LoginInput = z.infer<typeof LoginSchema>;
