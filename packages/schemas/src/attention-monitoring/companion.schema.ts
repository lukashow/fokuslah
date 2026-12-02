import { HAND_ACTIVITY_STATES, HAND_CHECK_RESULTS } from '@fokuslah/shared';
import { z } from 'zod';
import { CalibrationHandSamplesSchema } from '../focus-sessions/storage.schema';

/** Informational camera label for `HAND` profiles, e.g. `android:<model>` (domain-model §4.1). */
const deviceLabel = z.string().trim().min(1).max(100);
const algorithmVersion = z.int().positive();

/**
 * `companion:signal` (FR-ATT-09): sent on every state or check change plus a heartbeat.
 * `at` is server-adjusted epoch ms; numbers only, never frames or landmarks.
 */
export const CompanionSignalSchema = z.strictObject({
  sessionId: z.uuid(),
  at: z.int().positive(),
  handState: z.enum(HAND_ACTIVITY_STATES),
  phoneDetected: z.boolean().nullable(),
  handCheck: z.enum(HAND_CHECK_RESULTS),
  fps: z.number().nonnegative().max(120),
});

export type CompanionSignal = z.infer<typeof CompanionSignalSchema>;

/** `companion:signal` as relayed to the session host, tagged with the sending companion. */
export const CompanionSignalRelaySchema = CompanionSignalSchema.extend({ companionId: z.uuid() });

export type CompanionSignalRelay = z.infer<typeof CompanionSignalRelaySchema>;

/** `companion:calibration` (FR-ATT-15): sent after a non-`BAD` on-phone calibration. */
export const CompanionCalibrationSchema = z.strictObject({
  handSamples: CalibrationHandSamplesSchema,
  deviceLabel,
  algorithmVersion,
});

export type CompanionCalibration = z.infer<typeof CompanionCalibrationSchema>;

/** `companion:calibration` as relayed to the host, tagged with the sending companion. */
export const CompanionCalibrationRelaySchema = CompanionCalibrationSchema.extend({
  companionId: z.uuid(),
});

export type CompanionCalibrationRelay = z.infer<typeof CompanionCalibrationRelaySchema>;

/** `companion:hand-profile` (FR-ATT-15): host → one addressed companion. */
export const CompanionHandProfileSchema = z.strictObject({
  companionId: z.uuid(),
  profileId: z.uuid(),
  handSamples: CalibrationHandSamplesSchema,
  deviceLabel,
  algorithmVersion,
});

export type CompanionHandProfile = z.infer<typeof CompanionHandProfileSchema>;

/** `companion:check-reset` (BR-MON-23): session host → one addressed, bound companion. */
export const CompanionCheckResetSchema = z.strictObject({
  companionId: z.uuid(),
  sessionId: z.uuid(),
});

export type CompanionCheckReset = z.infer<typeof CompanionCheckResetSchema>;
