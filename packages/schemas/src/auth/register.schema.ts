import { z } from 'zod';
import { EmailSchema } from '../common/email.schema';
import { LocaleSchema, TimezoneSchema } from '../common/primitives.schema';
import { PasswordSchema } from '../common/password.schema';

/**
 * `POST /auth/register` (FR-AUTH-01). `termsVersion` is any non-empty string:
 * a syntactically valid but outdated version is a domain error
 * (`AUTH_TERMS_OUTDATED`, decided against `TERMS_VERSION` by the service),
 * not a schema violation.
 */
export const RegisterSchema = z.object({
  email: EmailSchema,
  displayName: z.string().min(2).max(50),
  password: PasswordSchema,
  acceptTerms: z.literal(true),
  termsVersion: z.string().min(1).max(20),
  timezone: TimezoneSchema.optional(),
  locale: LocaleSchema.optional(),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
