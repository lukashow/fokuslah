import { HABIT_ICON_NAMES, type HabitIconName } from '@fokuslah/shared';
import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  habitFrequencyEnum,
  habitScheduleModeEnum,
  mediaKindEnum,
  mediaSourceEnum,
} from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { focusSessions, tasks } from './session-links';
import { users } from './users';

export { tasks };

export const habits = pgTable(
  'habits',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar({ length: 60 }).notNull(),
    description: text().notNull().default(''),
    icon: text().$type<HabitIconName>().notNull(),
    frequency: habitFrequencyEnum().notNull(),
    timesPerWeek: integer(),
    timesPerMonth: integer(),
    scheduleMode: habitScheduleModeEnum().notNull().default('TIME_OF_DAY'),
    reminderTimes: text().array().notNull().default([]),
    intervalMinutes: integer(),
    activeFrom: varchar({ length: 5 }),
    activeTo: varchar({ length: 5 }),
    dailyTarget: integer().notNull().default(1),
    remindersEnabled: boolean().notNull().default(true),
    hydrationAmountMl: integer(),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('habits_user_id_idx').on(t.userId),
    check('habits_name_chk', sql`length(trim(${t.name})) > 0`),
    check(
      'habits_icon_chk',
      sql`${t.icon} in (${sql.join(
        HABIT_ICON_NAMES.map((icon) => sql`${icon}`),
        sql`, `,
      )})`.inlineParams(),
    ),
    check(
      'habits_frequency_fields_chk',
      sql`(${t.frequency} = 'DAILY' AND ${t.timesPerWeek} IS NULL AND ${t.timesPerMonth} IS NULL) OR (${t.frequency} = 'WEEKLY' AND ${t.timesPerWeek} IS NOT NULL AND ${t.timesPerWeek} BETWEEN 1 AND 7 AND ${t.timesPerMonth} IS NULL) OR (${t.frequency}::text = 'MONTHLY' AND ${t.timesPerMonth} IS NOT NULL AND ${t.timesPerMonth} BETWEEN 1 AND 31 AND ${t.timesPerWeek} IS NULL)`,
    ),
    check(
      'habits_schedule_chk',
      sql`(${t.scheduleMode} = 'TIME_OF_DAY' AND ${t.intervalMinutes} IS NULL AND ${t.activeFrom} IS NULL AND ${t.activeTo} IS NULL AND cardinality(${t.reminderTimes}) <= 3 AND (${t.remindersEnabled} = false OR cardinality(${t.reminderTimes}) >= 1)) OR (${t.scheduleMode} = 'INTERVAL' AND ${t.frequency} = 'DAILY' AND ${t.intervalMinutes} IS NOT NULL AND ${t.intervalMinutes} BETWEEN 15 AND 180 AND ${t.activeFrom} IS NOT NULL AND ${t.activeTo} IS NOT NULL AND ${t.activeFrom} < ${t.activeTo} AND cardinality(${t.reminderTimes}) = 0)`,
    ),
    check(
      'habits_non_daily_no_reminders_chk',
      sql`${t.frequency} = 'DAILY' OR (${t.remindersEnabled} = false AND cardinality(${t.reminderTimes}) = 0 AND ${t.scheduleMode} = 'TIME_OF_DAY')`,
    ),
    check('habits_daily_target_chk', sql`${t.dailyTarget} BETWEEN 1 AND 30`),
    check(
      'habits_hydration_amount_chk',
      sql`${t.hydrationAmountMl} IS NULL OR ${t.hydrationAmountMl} BETWEEN 50 AND 2000`,
    ),
  ],
);

export const habitCheckIns = pgTable(
  'habit_check_ins',
  {
    id: id(),
    habitId: uuid()
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    localDate: date().notNull(),
    sequence: integer().notNull().default(1),
    loggedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    clientRequestId: varchar({ length: 100 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('habit_check_ins_habit_id_local_date_sequence_uq').on(
      t.habitId,
      t.localDate,
      t.sequence,
    ),
    uniqueIndex('habit_check_ins_habit_client_request_uq')
      .on(t.habitId, t.clientRequestId)
      .where(sql`${t.clientRequestId} is not null`),
  ],
);

export const hydrationLogs = pgTable(
  'hydration_logs',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    habitCheckInId: uuid().references(() => habitCheckIns.id, { onDelete: 'cascade' }),
    loggedAt: timestamp({ withTimezone: true }).notNull(),
    localDate: date().notNull(),
    amountMl: integer().notNull().default(250),
    createdAt: createdAt(),
  },
  (t) => [
    index('hydration_logs_user_id_local_date_idx').on(t.userId, t.localDate),
    uniqueIndex('hydration_logs_habit_check_in_id_uq').on(t.habitCheckInId),
    check('hydration_logs_amount_ml_chk', sql`${t.amountMl} BETWEEN 50 AND 2000`),
  ],
);

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: id(),
    kind: mediaKindEnum().notNull(),
    source: mediaSourceEnum().notNull(),
    title: text().notNull(),
    url: text().notNull(),
    license: text().notNull(),
    attribution: text(),
    isActive: boolean().notNull().default(true),
    sortOrder: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('media_assets_kind_is_active_sort_order_idx').on(t.kind, t.isActive, t.sortOrder),
    check(
      'media_assets_source_url_chk',
      sql`(${t.source} = 'STATIC' AND ${t.kind} <> 'MUSIC' AND ${t.url} LIKE '/media/%') OR (${t.source} = 'STATIC' AND ${t.kind} = 'MUSIC' AND ${t.url} LIKE '/media/music/%') OR (${t.source} = 'STREAM' AND ${t.kind} = 'MUSIC' AND ${t.url} LIKE 'https://%') OR (${t.source} = 'YOUTUBE' AND ${t.url} ~ '^[a-zA-Z0-9_-]{11}$')`,
    ),
  ],
);

export const tasksRelations = relations(tasks, ({ one }) => ({
  user: one(users, { fields: [tasks.userId], references: [users.id] }),
  createdInSession: one(focusSessions, {
    fields: [tasks.createdInSessionId],
    references: [focusSessions.id],
    relationName: 'taskCreatedInSession',
  }),
}));
export const habitsRelations = relations(habits, ({ one, many }) => ({
  user: one(users, { fields: [habits.userId], references: [users.id] }),
  checkIns: many(habitCheckIns),
}));
export const habitCheckInsRelations = relations(habitCheckIns, ({ one }) => ({
  habit: one(habits, { fields: [habitCheckIns.habitId], references: [habits.id] }),
}));
export const hydrationLogsRelations = relations(hydrationLogs, ({ one }) => ({
  user: one(users, { fields: [hydrationLogs.userId], references: [users.id] }),
}));
