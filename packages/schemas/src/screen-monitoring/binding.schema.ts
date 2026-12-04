import { z } from 'zod';
import { BROWSER_ONLY_CONSENT_VERSION } from '@fokuslah/shared';

// These are ephemeral correlation identifiers, not login credentials or share proofs.
const id = z.uuidv4();
// Request identity is derived from the authenticated host socket, never from the payload.
export const BrowserOnlyLeaseRequestSchema = z.strictObject({
  consentVersion: z.literal(BROWSER_ONLY_CONSENT_VERSION),
  sessionId: id.optional(),
});
export const BrowserOnlyLeaseReplySchema = z.strictObject({ leaseId: id }).nullable();
/** CR-0024: the binding protocol is removed; releasing a lease reuses the reply id shape. */
export const ScreenReleaseSchema = z.strictObject({ bindingId: id });
export const ScreenTrackRequestSchema = z.strictObject({
  requestId: id,
});
export const ScreenTrackReplySchema = z.strictObject({ requestId: id, ok: z.literal(true) });
