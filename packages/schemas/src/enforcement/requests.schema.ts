import {
  normalizeRegistrableDomain,
  PLATFORMS,
  TEMP_UNLOCK_MAX_MINUTES,
  WEB_STRATEGIES,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

/** Browser settings are not a back door into disabled Android policy. */
export const EnforcementSettingsSchema = z.strictObject({
  focusModeEnabled: z.boolean(),
  webStrategy: z.enum(WEB_STRATEGIES),
  dailyAccountabilityEnabled: z.boolean(),
});
export const UpdateEnforcementSettingsSchema = EnforcementSettingsSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
);
export const WebAllowlistEntrySchema = z.strictObject({
  id: z.uuid(),
  domain: z.string(),
  presetId: z.uuid().nullable(),
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});
export const WebAllowlistListSchema = z.array(WebAllowlistEntrySchema);
// As on distraction target CRUD, accept user-entered hosts/URLs. Persist only the normalized domain.
export const CreateWebAllowlistEntrySchema = z.strictObject({
  domain: z
    .string()
    .trim()
    .min(1)
    .refine((v) => normalizeRegistrableDomain(v) !== null),
});
export const TemporaryUnlockSchema = z.strictObject({
  minutes: z.int().min(1).max(TEMP_UNLOCK_MAX_MINUTES),
});
export const EmergencyUnlockSchema = z.strictObject({ phrase: z.string().trim().min(1) });
/** Unlike user-authored settings, automatic signals must already be minimal on the wire (PRV-04/05). */
const event = z
  .strictObject({
    id: z.uuid(),
    occurredAt: z.iso.datetime({ offset: true }),
    platform: z.enum(PLATFORMS),
    target: z.string().min(1),
  })
  .refine(
    (v) =>
      v.platform === 'WEB'
        ? normalizeRegistrableDomain(v.target) === v.target
        : /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*$/.test(v.target),
    { path: ['target'], message: 'Expected a registrable domain or package name' },
  );
export const RecordInterceptsSchema = z.strictObject({ events: z.array(event) });
export const InterceptsAcceptedSchema = z.strictObject({ accepted: z.int().nonnegative() });
export type EnforcementSettings = z.output<typeof EnforcementSettingsSchema>;
export type UpdateEnforcementSettingsInput = z.output<typeof UpdateEnforcementSettingsSchema>;
export type WebAllowlistEntry = z.output<typeof WebAllowlistEntrySchema>;
export type CreateWebAllowlistEntryInput = z.output<typeof CreateWebAllowlistEntrySchema>;
export type TemporaryUnlockInput = z.output<typeof TemporaryUnlockSchema>;
export type EmergencyUnlockInput = z.output<typeof EmergencyUnlockSchema>;
export type RecordInterceptsInput = z.output<typeof RecordInterceptsSchema>;
