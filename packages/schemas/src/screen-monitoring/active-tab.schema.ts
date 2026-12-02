import { normalizeRegistrableDomain } from '@fokuslah/shared';
import { z } from 'zod';

/** FR-SCR-08. Reject, rather than redact, malformed inbound events. The
 * authenticated socket binding supplies identity; this is not a share proof. */
export const ExtensionActiveTabSchema = z.strictObject({
  domain: z
    .string()
    .min(1)
    .max(253)
    .refine((value) => normalizeRegistrableDomain(value) === value),
  at: z.iso.datetime(),
  sessionId: z.uuid().optional(),
});

export type ExtensionActiveTab = z.output<typeof ExtensionActiveTabSchema>;
