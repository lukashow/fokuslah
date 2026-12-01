import {
  DISTRACTION_CATEGORIES,
  DISTRACTION_KINDS,
  DISTRACTION_SOURCES,
  PAUSE_REASONS,
  PLATFORMS,
  RUN_STATES,
  SESSION_CATEGORIES,
  SESSION_END_REASONS,
  SESSION_PHASES,
  SESSION_STATUSES,
  SESSION_TIMER_BOUNDS,
  VIOLATION_END_REASONS,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
import { createTimerConfigSchema } from '../common/timer-config.schema';
import { PaginationQuerySchema, paginated } from '../common/pagination.schema';
import { MonitoringDefaultsSchema } from '../users/preferences.schema';
import { SessionMetricsSnapshotSchema } from './storage.schema';

/** One selected task of a session (domain-model §3.2a). Removed tasks stay visible. */
export const FocusSessionTaskSchema = z.object({
  taskId: z.uuid(),
  title: z.string().max(200),
  largeTaskId: z.uuid().nullable(),
  isCurrent: z.boolean(),
  removed: z.boolean(),
});

/**
 * focus-sessions §5: response of every command, `GET /focus-sessions/active`,
 * `GET /focus-sessions/:id` and the `session:updated` event.
 */
export function createFocusSessionStateSchema(
  minFocusMinutes: number = SESSION_TIMER_BOUNDS.focusMinutes.min,
) {
  return z.object({
    id: z.uuid(),
    name: z.string().min(1).max(100),
    category: z.enum(SESSION_CATEGORIES),
    intendedActivity: z.string().max(500).nullable(),
    tasks: z.array(FocusSessionTaskSchema),
    currentTaskId: z.uuid().nullable(),
    taskBlockId: z.uuid().nullable(),
    status: z.enum(SESSION_STATUSES),
    currentPhase: z.enum(SESSION_PHASES),
    currentCycle: z.int().positive(),
    plannedCycles: z.int().positive(),
    runState: z.enum(RUN_STATES),
    pauseReason: z.enum(PAUSE_REASONS).nullable(),
    phaseStartedAt: isoDateTime(),
    phasePlannedSeconds: z.int().nonnegative(),
    phaseElapsedSeconds: z.int().nonnegative(),
    runStateChangedAt: isoDateTime(),
    timerConfig: createTimerConfigSchema(minFocusMinutes),
    monitoringConfig: MonitoringDefaultsSchema,
    isMonitored: z.boolean(),
    calibrationProfileId: z.uuid().nullable(),
    hostConnected: z.boolean(),
    isHost: z.boolean(),
    startedAt: isoDateTime(),
    endedAt: isoDateTime().nullable(),
    endReason: z.enum(SESSION_END_REASONS).nullable(),
    liveMetrics: SessionMetricsSnapshotSchema,
    serverTime: isoDateTime(),
  });
}

export const FocusSessionStateSchema = createFocusSessionStateSchema();

export type FocusSessionState = z.infer<typeof FocusSessionStateSchema>;
/** Request/response input shape; instants are `Date` before serialization. */
export type FocusSessionStateInput = z.input<typeof FocusSessionStateSchema>;

/** `GET /focus-sessions/active` (FR-SES-02). */
export function createActiveFocusSessionSchema(
  minFocusMinutes: number = SESSION_TIMER_BOUNDS.focusMinutes.min,
) {
  return z.object({ session: createFocusSessionStateSchema(minFocusMinutes).nullable() });
}

export const ActiveFocusSessionSchema = createActiveFocusSessionSchema();

export type ActiveFocusSession = z.infer<typeof ActiveFocusSessionSchema>;

/** Optional caller connection id used to answer `isHost` (FR-SES-05). */
export const SessionConnectionQuerySchema = z.object({
  connectionId: z.string().min(1).max(128).optional(),
});

export type SessionConnectionQuery = z.infer<typeof SessionConnectionQuerySchema>;

/** `GET /focus-sessions` query (FR-SES-10). `from`/`to` are local dates, inclusive. */
export const FocusSessionListQuerySchema = PaginationQuerySchema.extend({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  category: z.enum(SESSION_CATEGORIES).optional(),
  status: z.enum(SESSION_STATUSES).optional(),
}).refine((query) => !query.from || !query.to || query.from <= query.to, {
  message: '`from` must not be after `to`',
  path: ['from'],
});

export type FocusSessionListQuery = z.infer<typeof FocusSessionListQuerySchema>;

/**
 * History row. Ended sessions read the persisted metrics; an active session
 * reports zeros because no metric is final yet.
 */
export const FocusSessionListItemSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(100),
  category: z.enum(SESSION_CATEGORIES),
  status: z.enum(SESSION_STATUSES),
  currentCycle: z.int().positive(),
  plannedCycles: z.int().positive(),
  startedAt: isoDateTime(),
  endedAt: isoDateTime().nullable(),
  endReason: z.enum(SESSION_END_REASONS).nullable(),
  isMonitored: z.boolean(),
  plannedFocusSeconds: z.int().nonnegative(),
  focusSeconds: z.int().nonnegative(),
  productiveSeconds: z.int().nonnegative(),
  productivityPercent: z.number().min(0).max(100).nullable(),
  violationCount: z.int().nonnegative(),
});

export type FocusSessionListItem = z.infer<typeof FocusSessionListItemSchema>;

export const FocusSessionListSchema = paginated(FocusSessionListItemSchema);

export type FocusSessionList = z.infer<typeof FocusSessionListSchema>;

/** `DistractionEvent` (domain-model §3.3) as returned by the session detail. */
export const DistractionEventSchema = z.object({
  id: z.uuid(),
  kind: z.enum(DISTRACTION_KINDS),
  source: z.enum(DISTRACTION_SOURCES),
  startedAt: isoDateTime(),
  endedAt: isoDateTime().nullable(),
  endReason: z.enum(VIOLATION_END_REASONS).nullable(),
  category: z.enum(DISTRACTION_CATEGORIES).nullable(),
  target: z.string().max(255).nullable(),
  platform: z.enum(PLATFORMS).nullable(),
});

export type DistractionEvent = z.infer<typeof DistractionEventSchema>;

/** `GET /focus-sessions/:id` (focus-sessions §6). */
export function createFocusSessionDetailSchema(
  minFocusMinutes: number = SESSION_TIMER_BOUNDS.focusMinutes.min,
) {
  return z.object({
    session: createFocusSessionStateSchema(minFocusMinutes),
    distractions: z.array(DistractionEventSchema),
  });
}

export const FocusSessionDetailSchema = createFocusSessionDetailSchema();

export type FocusSessionDetail = z.infer<typeof FocusSessionDetailSchema>;

/** BR-GOAL-03: progress of one goal window at the session end. */
export const GoalProgressSchema = z.object({
  targetMinutes: z.int().positive(),
  productiveSeconds: z.int().nonnegative(),
  /** Raw percentage of the target, not capped at 100. */
  percent: z.number().nonnegative(),
  onTrack: z.boolean(),
});

export type GoalProgress = z.infer<typeof GoalProgressSchema>;

export const InsightSeveritySchema = z.enum(['INFO', 'SUGGESTION']);

/** Rules-based, deterministic insight (analytics §4.1); rendered from i18n keys. */
export const SessionInsightSchema = z.object({
  code: z.string().min(1).max(60),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
  severity: InsightSeveritySchema,
});

export type SessionInsight = z.infer<typeof SessionInsightSchema>;

const SessionTaskRefSchema = z.object({
  taskId: z.uuid(),
  title: z.string().max(200),
});

/** `GET /focus-sessions/:id/summary` (FR-SES-08, focus-sessions §3.6). */
export const SessionSummarySchema = z.object({
  sessionId: z.uuid(),
  name: z.string().min(1).max(100),
  category: z.enum(SESSION_CATEGORIES),
  status: z.enum(SESSION_STATUSES),
  startedAt: isoDateTime(),
  endedAt: isoDateTime().nullable(),
  metrics: SessionMetricsSnapshotSchema,
  goals: z.object({
    daily: GoalProgressSchema.nullable(),
    weekly: GoalProgressSchema.nullable(),
    monthly: GoalProgressSchema.nullable(),
  }),
  insights: z.array(SessionInsightSchema).max(5),
  tasksCompleted: z.array(SessionTaskRefSchema),
  tasksAdded: z.array(SessionTaskRefSchema),
});

export type SessionSummary = z.infer<typeof SessionSummarySchema>;
