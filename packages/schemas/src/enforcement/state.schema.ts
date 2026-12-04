import {
  ANDROID_NOTIFICATION_SUPPRESSION_MODES,
  ENFORCEMENT_OVERRIDE_KINDS,
  WEB_STRATEGIES,
} from '@fokuslah/shared';
import { z } from 'zod';

const instant = z.iso.datetime();
// Lease versions use epoch milliseconds. Keep the generated Kotlin wire type 64-bit.
const version = z.int().nonnegative().meta({ format: 'int64' });
export const EnforcementStateSchema = z.strictObject({
  version,
  computedAt: instant,
  validUntil: instant,
  focusLock: z.strictObject({
    active: z.boolean(),
    sessionId: z.uuid().optional(),
    endsAtEstimate: instant.optional(),
  }),
  dailyLock: z.strictObject({
    active: z.boolean(),
    progressMinutes: z.number().nonnegative(),
    targetMinutes: z.int().positive().nullable(),
  }),
  unlock: z.strictObject({ kind: z.enum(ENFORCEMENT_OVERRIDE_KINDS), endsAt: instant }).optional(),
  web: z.strictObject({
    mode: z.enum(['OFF', ...WEB_STRATEGIES]),
    blockedDomains: z.array(z.string()),
    allowedDomains: z.array(z.string()),
  }),
  android: z.strictObject({
    active: z.boolean(),
    blockedPackages: z.array(z.string()),
    suppressNotifications: z.boolean(),
    notificationSuppressionMode: z.enum(ANDROID_NOTIFICATION_SUPPRESSION_MODES),
  }),
});
export const EnforcementAckSchema = z.strictObject({
  deviceId: z.uuid(),
  version,
  applied: z.boolean(),
  error: z.string().optional(),
});
export const EnforcementDeviceStatusSchema = z.strictObject({
  deviceId: z.uuid(),
  version,
  applied: z.boolean(),
  at: instant,
});
export type EnforcementState = z.output<typeof EnforcementStateSchema>;
export type EnforcementAckInput = z.output<typeof EnforcementAckSchema>;
export type EnforcementDeviceStatus = z.output<typeof EnforcementDeviceStatusSchema>;
