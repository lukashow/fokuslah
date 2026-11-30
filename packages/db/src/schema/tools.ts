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
import { habitFrequencyEnum, mediaKindEnum, mediaSourceEnum } from '../enums';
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
    icon: text().$type<HabitIconName>().notNull(),
    frequency: habitFrequencyEnum().notNull(),
    timesPerWeek: integer(),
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
      'habits_times_per_week_chk',
      sql`(${t.frequency} = 'DAILY' AND ${t.timesPerWeek} IS NULL) OR (${t.frequency} = 'WEEKLY' AND ${t.timesPerWeek} IS NOT NULL AND ${t.timesPerWeek} BETWEEN 1 AND 7)`,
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
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('habit_check_ins_habit_id_local_date_uq').on(t.habitId, t.localDate)],
);

export const hydrationLogs = pgTable(
  'hydration_logs',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    loggedAt: timestamp({ withTimezone: true }).notNull(),
    localDate: date().notNull(),
    amountMl: integer().notNull().default(250),
    createdAt: createdAt(),
  },
  (t) => [
    index('hydration_logs_user_id_local_date_idx').on(t.userId, t.localDate),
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
      sql`(${t.source} = 'STATIC' AND ${t.url} LIKE '/media/%') OR (${t.source} = 'YOUTUBE' AND ${t.url} ~ '^[a-zA-Z0-9_-]{11}$')`,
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
