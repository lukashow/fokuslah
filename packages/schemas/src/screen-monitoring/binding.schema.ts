import { z } from 'zod';
import { BROWSER_ONLY_CONSENT_VERSION, isReviewedTabContext } from '@fokuslah/shared';

// These are ephemeral correlation identifiers, not login credentials or share proofs.
const id = z.uuidv4();
const generation = z.int().nonnegative();
const privacy = z.enum(['ELIGIBLE', 'EXCLUDED', 'UNKNOWN']);
const readiness = z.enum(['READY', 'MISSING', 'BUSY', 'PERMISSION', 'ERROR']);
// Request identity is derived from the authenticated host socket, never from the payload.
export const BrowserOnlyLeaseRequestSchema = z.strictObject({
  consentVersion: z.literal(BROWSER_ONLY_CONSENT_VERSION),
  sessionId: id.optional(),
});
export const BrowserOnlyLeaseReplySchema = z.strictObject({ leaseId: id }).nullable();
export const ScreenPairSchema = z.strictObject({ challenge: id });
export const ExtensionPairSchema = ScreenPairSchema.extend({ deviceId: z.uuid() });
export const ScreenBoundSchema = ScreenPairSchema.extend({ bindingId: id });
export const ScreenObserveSchema = z.strictObject({
  bindingId: id,
  sessionId: z.uuid().nullable(),
});
export const ScreenStatusSchema = z.strictObject({
  bindingId: id.nullable(),
  challenge: id.optional(),
  generation,
  privacy,
  readiness,
});
export const ExtensionPrivacySchema = z.strictObject({
  bindingId: id,
  generation,
  privacy,
  readiness: z.enum(['READY', 'PERMISSION', 'ERROR']),
});
export const ScreenShareSchema = z.strictObject({
  bindingId: id,
  live: z.boolean(),
  sequence: z.int().positive().optional(),
});
export const ScreenReleaseSchema = z.strictObject({ bindingId: id });
export const ExtensionPresenceSchema = z.strictObject({ deviceId: z.uuid() });
export const ScreenLiveRequestSchema = z.strictObject({
  requestId: id,
  bindingId: id,
  sessionId: z.uuid(),
  generation,
});
export const ScreenSurfaceReplySchema = z.strictObject({
  requestId: id,
  proof: z.string().regex(/^[a-f0-9]{64}$/),
});
// Tab decisions must witness the exact last domain event, not just "some eligible tab".
// No additional domain, URL, or history is sent on the privacy channel.
export const ScreenPrivacyRequestSchema = ScreenLiveRequestSchema.extend({
  tabAt: z.iso.datetime().optional(),
});
export const ScreenSampleSchema = ScreenPrivacyRequestSchema.omit({ requestId: true });
export const ScreenReadinessRequestSchema = ScreenLiveRequestSchema.pick({
  requestId: true,
  bindingId: true,
});
export const ScreenPrivacyReplySchema = z.strictObject({ requestId: id, ok: z.literal(true) });
export const ScreenContextReplySchema = ScreenSurfaceReplySchema.extend({
  context: z
    .strictObject({
      domain: z.string().max(253),
      routeTemplate: z.string().max(80),
      pageType: z.string().max(32),
      title: z.string().max(80).optional(),
    })
    .refine(isReviewedTabContext),
});
export type ExtensionPrivacy = z.output<typeof ExtensionPrivacySchema>;
export type ScreenStatus = z.output<typeof ScreenStatusSchema>;
