import {
  PAUSE_REASONS,
  SESSION_END_REASONS,
  SESSION_MAX_TASKS,
  SESSION_PHASES,
  type FocusSessionEventType,
} from '@fokuslah/shared';
import { z } from 'zod';

const count = z.int().nonnegative();
export const SessionMetricsSnapshotSchema = z.strictObject({
  totalSeconds: count,
  plannedFocusSeconds: count,
  focusSeconds: count,
  breakSeconds: count,
  pausedSeconds: count,
  violationSeconds: count,
  productiveSeconds: count,
  productivityPercent: z.number().min(0).max(100).nullable(),
  violationCount: count,
  recoveryCount: count,
  interceptCount: count,
  timeToFirstViolationSeconds: count.nullable(),
  perTask: z.array(
    z.strictObject({ taskId: z.uuid(), focusSeconds: count, productiveSeconds: count }),
  ),
});
export type SessionMetricsSnapshot = z.infer<typeof SessionMetricsSnapshotSchema>;

const selection = z.strictObject({
  taskIds: z.array(z.uuid()).max(SESSION_MAX_TASKS),
  currentTaskId: z.uuid().nullable(),
});
const empty = z.strictObject({});
/** Writers validate the JSON payload against its specific event type, never arbitrary metadata. */
export const SessionEventPayloadSchemas = {
  STARTED: selection,
  TASKS_CHANGED: selection,
  CURRENT_TASK_CHANGED: z.strictObject({ currentTaskId: z.uuid().nullable() }),
  PAUSED: z.strictObject({ pauseReason: z.enum(PAUSE_REASONS) }),
  RESUMED: empty,
  AUTO_PAUSED: z.strictObject({ violationId: z.uuid() }),
  AUTO_RESUMED: empty,
  PHASE_STARTED: z.strictObject({ phase: z.enum(SESSION_PHASES), cycle: z.int().positive() }),
  PHASE_EXTENDED: z.strictObject({
    minutes: z.union([z.literal(5), z.literal(10), z.literal(15)]),
  }),
  BREAK_SKIPPED: empty,
  HOST_CHANGED: empty,
  ENDED: z.strictObject({ endReason: z.enum(SESSION_END_REASONS) }),
} satisfies Record<FocusSessionEventType, z.ZodType>;
export type SessionEventPayload = z.infer<
  (typeof SessionEventPayloadSchemas)[FocusSessionEventType]
>;

const point = z.strictObject({ x: z.number(), y: z.number() });
export const CalibrationHeadBoundsSchema = z.strictObject({
  yawMin: z.number(),
  yawMax: z.number(),
  pitchMin: z.number(),
  pitchMax: z.number(),
  baseline: z.strictObject({ yaw: z.number(), pitch: z.number() }),
});
export const CalibrationGazeBoundsSchema = z.strictObject({
  TL: point,
  TR: point,
  BL: point,
  BR: point,
});
const handClass = z
  .strictObject({
    mean: z.array(z.number()).nonempty(),
    variance: z.array(z.number().nonnegative()).nonempty(),
  })
  .refine((data) => data.mean.length === data.variance.length, 'Mismatched feature dimensions');
export const CalibrationHandSamplesSchema = z.strictObject({
  IDLE: handClass,
  PHONE: handClass,
  WORKING: handClass,
});
export type CalibrationHeadBounds = z.infer<typeof CalibrationHeadBoundsSchema>;
export type CalibrationGazeBounds = z.infer<typeof CalibrationGazeBoundsSchema>;
export type CalibrationHandSamples = z.infer<typeof CalibrationHandSamplesSchema>;
