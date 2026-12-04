import {
  BROWSER_ONLY_CONSENT_VERSION,
  SESSION_CATEGORIES,
  SESSION_TIMER_BOUNDS,
} from '@fokuslah/shared';
import { z } from 'zod';
import { createTimerConfigSchema } from '../common/timer-config.schema';
import { MonitoringDefaultsSchema } from '../users/preferences.schema';

/** Keep old snapshots readable; the start request requires the current version for SCREEN. */
export const SessionMonitoringConfigSchema = MonitoringDefaultsSchema.extend({
  browserOnlyConsentVersion: z.literal(BROWSER_ONLY_CONSENT_VERSION).optional(),
}).refine((v) => !v.browserOnlyConsentVersion || v.components.includes('SCREEN'), {
  message: 'Browser-only consent requires SCREEN',
});

/**
 * `POST /focus-sessions` (focus-sessions §6, BR-SES-01/17/18). The server stores
 * the timer and monitoring snapshots as sent; the client builds the editable
 * defaults with `buildSessionDefaults` (BR-SES-19).
 */
export function createStartFocusSessionSchema(
  minFocusMinutes: number = SESSION_TIMER_BOUNDS.focusMinutes.min,
) {
  return z
    .strictObject({
      name: z.string().trim().min(1).max(100),
      category: z.enum(SESSION_CATEGORIES),
      intendedActivity: z.string().trim().max(500).nullable().optional(),
      timerConfig: createTimerConfigSchema(minFocusMinutes),
      monitoringConfig: SessionMonitoringConfigSchema,
      calibrationProfileId: z.uuid().nullable().optional(),
      /** FR-SES-01a: 0–5 owned tasks; the limit is enforced with `SESSION_TASK_LIMIT`. */
      taskIds: z.array(z.uuid()).default([]),
      currentTaskId: z.uuid().nullable().optional(),
      taskBlockId: z.uuid().optional(),
      /** Socket id of the creating client, registered as the initial host (FR-SES-05). */
      connectionId: z.string().min(1).max(128).optional(),
    })
    .refine(
      (input) =>
        !input.monitoringConfig.components.includes('SCREEN') ||
        input.monitoringConfig.browserOnlyConsentVersion === BROWSER_ONLY_CONSENT_VERSION,
      {
        message: 'Current browser-only consent is required for SCREEN',
        path: ['monitoringConfig', 'browserOnlyConsentVersion'],
      },
    )
    .refine(
      (input) =>
        !input.monitoringConfig.components.includes('SCREEN') ||
        Boolean(input.intendedActivity?.trim()),
      {
        message: '`intendedActivity` is required when SCREEN monitoring is selected',
        path: ['intendedActivity'],
      },
    );
}

export const StartFocusSessionSchema = createStartFocusSessionSchema();

export type StartFocusSessionInput = z.infer<typeof StartFocusSessionSchema>;
