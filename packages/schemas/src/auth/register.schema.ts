import { LOCALES } from '@fokuslah/shared';
import { z } from 'zod';
import { EmailSchema } from '../common/email.schema';
import { PasswordSchema } from '../common/password.schema';
import { TimezoneSchema } from '../users/me.schema';

/** `POST /auth/register` (FR-AUTH-01). */
export const RegisterSchema = z.object({
  email: EmailSchema,
  displayName: z.string().min(2).max(50),
  password: PasswordSchema,
  acceptTerms: z.literal(true),
  termsVersion: z.string().min(1),
  timezone: TimezoneSchema.optional(),
  locale: z.enum(LOCALES).optional(),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
