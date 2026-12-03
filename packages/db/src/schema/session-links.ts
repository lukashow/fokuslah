import type {
  SessionMetricsSnapshot,
  TimerConfig,
  StartFocusSessionInput,
} from '@fokuslah/schemas';
import {
  TASK_BLOCK_MIN_MINUTES,
  TASK_BLOCK_MAX_MINUTES,
  SCHEDULING_STEP_MINUTES,
} from '@fokuslah/shared';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  taskStatusEnum,
  taskPriorityEnum,
  taskSourceEnum,
  taskBlockStatusEnum,
  taskBlockSourceEnum,
  pauseReasonEnum,
  runStateEnum,
  sessionCategoryEnum,
  sessionEndReasonEnum,
  sessionPhaseEnum,
  sessionStatusEnum,
} from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { users } from './users';
import { calibrationProfiles } from './monitoring';
// These three tables have reciprocal foreign keys. Keep the definitions together
// to avoid a module import cycle; domain modules re-export their own tables.

export const focusSessions = pgTable(
  'focus_sessions',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar({ length: 100 }).notNull(),
    category: sessionCategoryEnum().notNull(),
    intendedActivity: varchar({ length: 500 }),
    timerConfig: jsonb().$type<TimerConfig>().notNull(),
    monitoringConfig: jsonb().$type<StartFocusSessionInput['monitoringConfig']>().notNull(),
    isMonitored: boolean().notNull(),
    calibrationProfileId: uuid().references(() => calibrationProfiles.id, { onDelete: 'set null' }),
    currentTaskId: uuid().references((): AnyPgColumn => tasks.id, { onDelete: 'set null' }),
    taskBlockId: uuid().references((): AnyPgColumn => taskBlocks.id, { onDelete: 'set null' }),
    status: sessionStatusEnum().notNull(),
    currentPhase: sessionPhaseEnum().notNull(),
    currentCycle: integer().notNull(),
    runState: runStateEnum().notNull(),
    pauseReason: pauseReasonEnum(),
    phaseStartedAt: timestamp({ withTimezone: true }).notNull(),
    phasePlannedSeconds: integer().notNull(),
    phaseElapsedSeconds: integer().notNull(),
    runStateChangedAt: timestamp({ withTimezone: true }).notNull(),
    hostConnectionId: text(),
    lastHeartbeatAt: timestamp({ withTimezone: true }),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    endedAt: timestamp({ withTimezone: true }),
    endReason: sessionEndReasonEnum(),
    abortReasonText: varchar({ length: 280 }),
    metrics: jsonb().$type<SessionMetricsSnapshot>(),
    localDate: date().notNull(),
    hadOverride: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('focus_sessions_active_user_uq')
      .on(t.userId)
      .where(sql`${t.status} = 'ACTIVE'`),
    unique('focus_sessions_id_user_id_uq').on(t.id, t.userId),
    index('focus_sessions_user_id_local_date_idx').on(t.userId, t.localDate),
    index('focus_sessions_status_last_heartbeat_at_idx').on(t.status, t.lastHeartbeatAt),
    index('focus_sessions_task_block_id_idx').on(t.taskBlockId),
    index('focus_sessions_current_task_id_idx').on(t.currentTaskId),
    index('focus_sessions_calibration_profile_id_idx').on(t.calibrationProfileId),
    check('focus_sessions_name_chk', sql`length(trim(${t.name})) > 0`),
    check(
      'focus_sessions_phase_time_chk',
      sql`${t.phasePlannedSeconds} > 0 AND ${t.phaseElapsedSeconds} >= 0 AND ${t.currentCycle} >= 1`,
    ),
    check('focus_sessions_end_time_chk', sql`${t.endedAt} >= ${t.startedAt}`),
    check(
      'focus_sessions_pause_reason_chk',
      sql`(${t.runState} = 'PAUSED') = (${t.pauseReason} IS NOT NULL)`,
    ),
    check(
      'focus_sessions_intended_activity_chk',
      sql`NOT ((${t.monitoringConfig} -> 'components') ? 'SCREEN') OR length(trim(coalesce(${t.intendedActivity},''))) > 0`,
    ),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar({ length: 200 }).notNull(),
    notes: varchar({ length: 5000 }),
    status: taskStatusEnum().notNull().default('TODO'),
    priority: taskPriorityEnum().notNull().default('MEDIUM'),
    dueDate: date(),
    sortOrder: integer().notNull(),
    completedAt: timestamp({ withTimezone: true }),
    source: taskSourceEnum().notNull().default('USER'),
    estimatedMinutes: integer(),
    createdInSessionId: uuid().references((): AnyPgColumn => focusSessions.id, {
      onDelete: 'set null',
    }),
    productiveSecondsTotal: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('tasks_user_id_status_sort_order_idx').on(t.userId, t.status, t.sortOrder),
    unique('tasks_id_user_id_uq').on(t.id, t.userId),
    index('tasks_user_id_due_date_idx').on(t.userId, t.dueDate),
    index('tasks_created_in_session_id_idx').on(t.createdInSessionId),
    check('tasks_title_chk', sql`length(trim(${t.title})) > 0`),
    check('tasks_draft_source_chk', sql`${t.status} <> 'DRAFT' OR ${t.source} = 'AI'`),
    check('tasks_estimated_minutes_chk', sql`${t.estimatedMinutes} BETWEEN 5 AND 600`),
    check('tasks_productive_seconds_total_chk', sql`${t.productiveSecondsTotal} >= 0`),
    check(
      'tasks_status_completed_at_chk',
      sql`(${t.status} = 'DONE') = (${t.completedAt} IS NOT NULL)`,
    ),
  ],
);

export const taskBlocks = pgTable(
  'task_blocks',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    taskId: uuid().notNull(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    status: taskBlockStatusEnum().notNull().default('PLANNED'),
    source: taskBlockSourceEnum().notNull().default('USER'),
    isLocked: boolean().notNull().default(true),
    outsideAvailability: boolean().notNull(),
    focusSessionId: uuid().references((): AnyPgColumn => focusSessions.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('task_blocks_user_id_starts_at_idx').on(t.userId, t.startsAt),
    index('task_blocks_task_id_status_idx').on(t.taskId, t.status),
    index('task_blocks_status_starts_at_idx').on(t.status, t.startsAt),
    index('task_blocks_status_ends_at_idx').on(t.status, t.endsAt),
    foreignKey({
      name: 'task_blocks_task_owner_fk',
      columns: [t.taskId, t.userId],
      foreignColumns: [tasks.id, tasks.userId],
    }).onDelete('cascade'),
    index('task_blocks_focus_session_id_idx').on(t.focusSessionId),
    check(
      'task_blocks_duration_chk',
      sql`extract(epoch from (${t.endsAt} - ${t.startsAt})) BETWEEN ${TASK_BLOCK_MIN_MINUTES * 60} AND ${TASK_BLOCK_MAX_MINUTES * 60} AND mod(extract(epoch from (${t.endsAt} - ${t.startsAt})), ${SCHEDULING_STEP_MINUTES * 60}) = 0`.inlineParams(),
    ),
    check(
      'task_blocks_start_grid_chk',
      sql`mod(extract(epoch from ${t.startsAt}), ${SCHEDULING_STEP_MINUTES * 60}) = 0`.inlineParams(),
    ),
    check(
      'task_blocks_source_chk',
      sql`(${t.source} <> 'USER' OR ${t.isLocked}) AND (${t.source} <> 'AUTO' OR NOT ${t.outsideAvailability})`,
    ),
  ],
);
