import type { SessionEventPayload } from '@fokuslah/schemas';
import { relations, sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  distractionCategoryEnum,
  distractionKindEnum,
  distractionSourceEnum,
  focusSessionEventTypeEnum,
  platformEnum,
  screenReasonCodeEnum,
  screenRelevanceEnum,
  violationEndReasonEnum,
} from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { calibrationProfiles } from './monitoring';
import { focusSessions, tasks, taskBlocks } from './session-links';
import { users } from './users';

export { focusSessions };
const instant = () => timestamp({ withTimezone: true });
export const focusSessionEvents = pgTable(
  'focus_session_events',
  {
    id: id(),
    sessionId: uuid()
      .notNull()
      .references(() => focusSessions.id, { onDelete: 'cascade' }),
    type: focusSessionEventTypeEnum().notNull(),
    occurredAt: instant().notNull(),
    payload: jsonb().$type<SessionEventPayload>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('focus_session_events_session_id_occurred_at_idx').on(t.sessionId, t.occurredAt),
    index('focus_session_events_occurred_at_idx').on(t.occurredAt),
  ],
);

export const focusSessionTasks = pgTable(
  'focus_session_tasks',
  {
    id: id(),
    sessionId: uuid()
      .notNull()
      .references(() => focusSessions.id, { onDelete: 'cascade' }),
    taskId: uuid().references(() => tasks.id, { onDelete: 'set null' }),
    taskTitleSnapshot: varchar({ length: 200 }).notNull(),
    addedAt: instant().notNull(),
    removedAt: instant(),
    focusSeconds: integer().notNull().default(0),
    productiveSeconds: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('focus_session_tasks_session_id_task_id_uq').on(t.sessionId, t.taskId),
    index('focus_session_tasks_task_id_idx').on(t.taskId),
    check('focus_session_tasks_time_chk', sql`${t.removedAt} >= ${t.addedAt}`),
    check(
      'focus_session_tasks_seconds_chk',
      sql`${t.productiveSeconds} BETWEEN 0 AND ${t.focusSeconds}`,
    ),
  ],
);

export const distractionEvents = pgTable(
  'distraction_events',
  {
    id: uuid().primaryKey(),
    sessionId: uuid().notNull(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: distractionKindEnum().notNull(),
    source: distractionSourceEnum().notNull(),
    startedAt: instant().notNull(),
    endedAt: instant(),
    endReason: violationEndReasonEnum(),
    category: distractionCategoryEnum(),
    target: text(),
    platform: platformEnum(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'distraction_events_session_owner_fk',
      columns: [t.sessionId, t.userId],
      foreignColumns: [focusSessions.id, focusSessions.userId],
    }).onDelete('cascade'),
    index('distraction_events_session_id_started_at_idx').on(t.sessionId, t.startedAt),
    index('distraction_events_user_id_started_at_idx').on(t.userId, t.startedAt),
    check('distraction_events_time_chk', sql`${t.endedAt} >= ${t.startedAt}`),
    check(
      'distraction_events_intercept_chk',
      sql`${t.kind} <> 'INTERCEPT' OR (${t.endedAt} IS NOT NULL AND ${t.endedAt} = ${t.startedAt})`,
    ),
  ],
);

export const screenChecks = pgTable(
  'screen_checks',
  {
    id: id(),
    sessionId: uuid().notNull(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    checkedAt: instant().notNull(),
    relevance: screenRelevanceEnum().notNull(),
    category: distractionCategoryEnum(),
    confidence: real().notNull(),
    reasonCode: screenReasonCodeEnum().notNull(),
    latencyMs: integer().notNull(),
    provider: text().notNull(),
    model: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'screen_checks_session_owner_fk',
      columns: [t.sessionId, t.userId],
      foreignColumns: [focusSessions.id, focusSessions.userId],
    }).onDelete('cascade'),
    index('screen_checks_session_id_checked_at_idx').on(t.sessionId, t.checkedAt),
    index('screen_checks_user_id_idx').on(t.userId),
    check('screen_checks_confidence_chk', sql`${t.confidence} BETWEEN 0 AND 1`),
    check('screen_checks_latency_chk', sql`${t.latencyMs} >= 0`),
  ],
);

export const focusSessionsRelations = relations(focusSessions, ({ one, many }) => ({
  user: one(users, { fields: [focusSessions.userId], references: [users.id] }),
  currentTask: one(tasks, {
    fields: [focusSessions.currentTaskId],
    references: [tasks.id],
    relationName: 'currentTask',
  }),
  taskBlock: one(taskBlocks, {
    fields: [focusSessions.taskBlockId],
    references: [taskBlocks.id],
    relationName: 'startedFromBlock',
  }),
  calibrationProfile: one(calibrationProfiles, {
    fields: [focusSessions.calibrationProfileId],
    references: [calibrationProfiles.id],
  }),
  events: many(focusSessionEvents),
  selectedTasks: many(focusSessionTasks),
  distractions: many(distractionEvents),
  screenChecks: many(screenChecks),
}));
export const focusSessionEventsRelations = relations(focusSessionEvents, ({ one }) => ({
  session: one(focusSessions, {
    fields: [focusSessionEvents.sessionId],
    references: [focusSessions.id],
  }),
}));
export const focusSessionTasksRelations = relations(focusSessionTasks, ({ one }) => ({
  session: one(focusSessions, {
    fields: [focusSessionTasks.sessionId],
    references: [focusSessions.id],
  }),
  task: one(tasks, { fields: [focusSessionTasks.taskId], references: [tasks.id] }),
}));
export const distractionEventsRelations = relations(distractionEvents, ({ one }) => ({
  session: one(focusSessions, {
    fields: [distractionEvents.sessionId, distractionEvents.userId],
    references: [focusSessions.id, focusSessions.userId],
  }),
  user: one(users, { fields: [distractionEvents.userId], references: [users.id] }),
}));
export const screenChecksRelations = relations(screenChecks, ({ one }) => ({
  session: one(focusSessions, {
    fields: [screenChecks.sessionId, screenChecks.userId],
    references: [focusSessions.id, focusSessions.userId],
  }),
  user: one(users, { fields: [screenChecks.userId], references: [users.id] }),
}));
