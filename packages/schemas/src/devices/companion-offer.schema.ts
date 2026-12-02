import { COMPANION_OFFER_CLOSE_REASONS } from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

/** `POST /companion-offers` (FR-DEV-09); `focusSessionId` only for a re-offer to the active session. */
export const CreateCompanionOfferSchema = z.strictObject({
  focusSessionId: z.uuid().optional(),
});

export type CreateCompanionOfferInput = z.infer<typeof CreateCompanionOfferSchema>;

/** CompanionOffer (domain-model §4.4). */
export const CompanionOfferSchema = z.object({
  id: z.uuid(),
  focusSessionId: z.uuid().nullable(),
  expiresAt: isoDateTime(),
  acceptedByDeviceId: z.uuid().nullable(),
  acceptedAt: isoDateTime().nullable(),
  closedReason: z.enum(COMPANION_OFFER_CLOSE_REASONS).nullable(),
  createdAt: isoDateTime(),
});

export type CompanionOffer = z.infer<typeof CompanionOfferSchema>;

/** FR-DEV-03: the companion token; `sessionId` is null until the companion is bound. */
export const CompanionClaimResultSchema = z.object({
  accessToken: z.string().min(1),
  sessionId: z.uuid().nullable(),
  expiresAt: isoDateTime(),
});

export type CompanionClaimResult = z.infer<typeof CompanionClaimResultSchema>;

/** `companion:offer` (S → the user's Android device sockets). */
export const CompanionOfferEventSchema = z.object({
  offerId: z.uuid(),
  expiresAt: z.iso.datetime(),
  focusSessionId: z.uuid().nullable(),
});

export type CompanionOfferEvent = z.infer<typeof CompanionOfferEventSchema>;

/** `companion:offer-closed` (S → the user's Android and web sockets). */
export const CompanionOfferClosedEventSchema = z.object({
  offerId: z.uuid(),
  reason: z.enum(COMPANION_OFFER_CLOSE_REASONS),
  deviceId: z.uuid().nullable(),
});

export type CompanionOfferClosedEvent = z.infer<typeof CompanionOfferClosedEventSchema>;

/** `companion:status` (S → host); `companionId` is the companion's auth session id. */
export const CompanionStatusEventSchema = z.object({
  sessionId: z.uuid().nullable(),
  companionId: z.uuid(),
  connected: z.boolean(),
});

export type CompanionStatusEvent = z.infer<typeof CompanionStatusEventSchema>;

/** `companion:bound` (S → companion). */
export const CompanionBoundEventSchema = z.object({ sessionId: z.uuid() });

export type CompanionBoundEvent = z.infer<typeof CompanionBoundEventSchema>;
