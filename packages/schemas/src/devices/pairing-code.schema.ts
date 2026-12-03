import { PAIRING_CODE_LENGTH, PAIRING_PURPOSES } from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

/** POST /pairing-codes (device-pairing.md §6, BR-PAIR-01/05): only ANDROID_LOCKDOWN is issued. */
export const CreatePairingCodeSchema = z.strictObject({
  purpose: z.literal('ANDROID_LOCKDOWN'),
  focusSessionId: z.uuid(),
});

export const PairingCodeResultSchema = z.strictObject({
  code: z.string().length(PAIRING_CODE_LENGTH),
  url: z.string().min(1),
  expiresAt: isoDateTime(),
});

export const ClaimPairingCodeSchema = z.strictObject({
  code: z.string().trim().min(1).max(32),
});

export const PairingClaimedEventSchema = z.strictObject({
  purpose: z.enum(PAIRING_PURPOSES),
  deviceId: z.uuid().nullable().optional(),
  focusSessionId: z.uuid().nullable().optional(),
});

export type CreatePairingCodeInput = z.output<typeof CreatePairingCodeSchema>;
export type PairingCodeResult = z.output<typeof PairingCodeResultSchema>;
export type ClaimPairingCodeInput = z.output<typeof ClaimPairingCodeSchema>;
export type PairingClaimedEvent = z.output<typeof PairingClaimedEventSchema>;
