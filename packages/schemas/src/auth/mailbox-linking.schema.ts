import { z } from 'zod';
import { RegisterSchema } from './register.schema';

const confirmation = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/)
  .meta({ writeOnly: true });

// Social requests start with the provider; an address is derived from verified provider
// proof, never from an email supplied by the browser.
export const MailboxLinkStartSchema = z
  .discriminatedUnion('method', [
    z.strictObject({ method: z.literal('password'), email: RegisterSchema.shape.email }),
    z.strictObject({ method: z.enum(['google.com', 'github.com']) }),
  ])
  .meta({ id: 'MailboxLinkStart' });
export type MailboxLinkStartInput = z.infer<typeof MailboxLinkStartSchema>;

export const MailboxLinkStartResultSchema = z
  .strictObject({
    authorizeUrl: z.url().optional(),
  })
  .meta({ id: 'MailboxLinkStartResult' });

export const MailboxPasswordConfirmSchema = z
  .strictObject({
    method: z.literal('password'),
    confirmation,
    password: RegisterSchema.shape.password.meta({ writeOnly: true }),
  })
  .meta({ id: 'MailboxPasswordConfirm' });

// Only the confirmation page may submit a password. The server compares the requested
// method with the stored purpose and never accepts a client-supplied owner or provider subject.
export const MailboxLinkCompleteSchema = z
  .discriminatedUnion('method', [
    MailboxPasswordConfirmSchema,
    z.strictObject({ method: z.enum(['google.com', 'github.com']), confirmation }),
  ])
  .meta({ id: 'MailboxLinkComplete' });
export type MailboxLinkCompleteInput = z.infer<typeof MailboxLinkCompleteSchema>;
