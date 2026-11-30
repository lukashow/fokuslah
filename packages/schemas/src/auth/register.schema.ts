import { TERMS_VERSION } from '@fokuslah/shared';
import { z } from 'zod';
import { EmailSchema } from '../common/email.schema';
import { LocaleSchema, TimezoneSchema } from '../common/primitives.schema';
import { PasswordSchema } from '../common/password.schema';

/** `POST /auth/register` (FR-AUTH-01). */
export const RegisterSchema = z.object({
  email: EmailSchema,
  displayName: z.string().min(2).max(50),
  password: PasswordSchema,
  acceptTerms: z.literal(true),
  termsVersion: z.literal(TERMS_VERSION),
  timezone: TimezoneSchema.optional(),
  locale: LocaleSchema.optional(),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
