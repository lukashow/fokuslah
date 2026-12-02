import {
  HAND_CALIBRATION_QUALITIES,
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
/** One hand motion channel in palm widths per second (BR-MON-21): still p90/p99, working p50. */
const handChannel = z.strictObject({
  noise: z.number().nonnegative(),
  noiseHigh: z.number().nonnegative(),
  work: z.number().nonnegative(),
});
/** Hand calibration levels (domain-model §4.1); a `BAD` calibration is never stored or sent. */
export const CalibrationHandSamplesSchema = z.strictObject({
  translation: handChannel,
  articulation: handChannel,
  quality: z.enum(HAND_CALIBRATION_QUALITIES),
  fps: z.number().positive(),
});
export type CalibrationHeadBounds = z.infer<typeof CalibrationHeadBoundsSchema>;
export type CalibrationGazeBounds = z.infer<typeof CalibrationGazeBoundsSchema>;
export type CalibrationHandSamples = z.infer<typeof CalibrationHandSamplesSchema>;
