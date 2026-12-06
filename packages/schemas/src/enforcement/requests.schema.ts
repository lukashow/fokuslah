import {
  ANDROID_NOTIFICATION_SUPPRESSION_MODES,
  normalizeRegistrableDomain,
  PLATFORMS,
  TEMP_UNLOCK_MAX_MINUTES,
  WEB_STRATEGIES,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

const ANDROID_PACKAGE_RE = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;

/** Enforcement settings (domain-model §7.2). Android fields are only populated/writable when FEATURE_ENFORCEMENT is enabled. */
export const EnforcementSettingsSchema = z.strictObject({
  focusModeEnabled: z.boolean(),
  webStrategy: z.enum(WEB_STRATEGIES),
  dailyAccountabilityEnabled: z.boolean(),
  androidFocusEnabled: z.boolean().optional(),
  androidDailyEnabled: z.boolean().optional(),
  suppressNotifications: z.boolean().optional(),
  notificationSuppressionMode: z.enum(ANDROID_NOTIFICATION_SUPPRESSION_MODES).optional(),
});
export const UpdateEnforcementSettingsSchema = EnforcementSettingsSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
);
export const AndroidAppRuleSchema = z.strictObject({
  id: z.uuid(),
  packageName: z.string(),
  label: z.string(),
  blockDuringFocus: z.boolean(),
  blockBeforeDailyGoal: z.boolean(),
  presetId: z.uuid().nullable(),
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});
export const AndroidAppRuleListSchema = z.array(AndroidAppRuleSchema);
export const ReplaceAndroidAppRuleItemSchema = z.strictObject({
  packageName: z.string().trim().min(1).max(200).regex(ANDROID_PACKAGE_RE),
  label: z.string().trim().min(1).max(120),
  blockDuringFocus: z.boolean(),
  blockBeforeDailyGoal: z.boolean(),
  presetId: z.uuid().nullable().optional(),
});
export const ReplaceAndroidAppRulesSchema = z
  .strictObject({
    rules: z.array(ReplaceAndroidAppRuleItemSchema),
  })
  .refine((v) => new Set(v.rules.map((r) => r.packageName)).size === v.rules.length, {
    path: ['rules'],
    message: 'Duplicate Android package names are not allowed',
  });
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
export type AndroidAppRule = z.output<typeof AndroidAppRuleSchema>;
export type ReplaceAndroidAppRuleItem = z.output<typeof ReplaceAndroidAppRuleItemSchema>;
export type ReplaceAndroidAppRulesInput = z.output<typeof ReplaceAndroidAppRulesSchema>;
export type WebAllowlistEntry = z.output<typeof WebAllowlistEntrySchema>;
export type CreateWebAllowlistEntryInput = z.output<typeof CreateWebAllowlistEntrySchema>;
export type TemporaryUnlockInput = z.output<typeof TemporaryUnlockSchema>;
export type EmergencyUnlockInput = z.output<typeof EmergencyUnlockSchema>;
export type RecordInterceptsInput = z.output<typeof RecordInterceptsSchema>;
