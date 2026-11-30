import { FLEXIBLE_DEFAULT_WINDOW, SCHEDULING_STEP_MINUTES, WEEKDAYS } from '@fokuslah/shared';
import { relations, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  fixedBlockCategoryEnum,
  flexibleBlockCategoryEnum,
  flexiblePlacementSourceEnum,
  weekdayEnum,
} from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { focusSessions, taskBlocks, tasks } from './session-links';
import { users } from './users';

export { taskBlocks };

const userId = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });
const instant = () => timestamp({ withTimezone: true });
const onTimeGrid = (column: AnyPgColumn) =>
  sql`mod(extract(epoch from ${column}), ${SCHEDULING_STEP_MINUTES * 60}) = 0`.inlineParams();

export const calendarEvents = pgTable(
  'calendar_events',
  {
    id: id(),
    userId: userId(),
    title: varchar({ length: 120 }).notNull(),
    description: varchar({ length: 2000 }),
    startsAt: instant().notNull(),
    endsAt: instant(),
    allDay: boolean().notNull(),
    isCountdown: boolean().notNull(),
    // Computed at write time from allDay unless explicitly supplied.
    isBusy: boolean().notNull(),
    color: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('calendar_events_user_id_starts_at_idx').on(t.userId, t.startsAt),
    check('calendar_events_title_chk', sql`length(trim(${t.title})) > 0`),
    check('calendar_events_time_chk', sql`${t.endsAt} >= ${t.startsAt}`),
  ],
);

export const availabilityWindows = pgTable(
  'availability_windows',
  {
    id: id(),
    userId: userId(),
    weekday: weekdayEnum().notNull(),
    startTime: time().notNull(),
    endTime: time().notNull(),
    isPreferred: boolean().notNull().default(false),
    effectiveFrom: date(),
    effectiveTo: date(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('availability_windows_user_id_weekday_idx').on(t.userId, t.weekday),
    check('availability_windows_effective_dates_chk', sql`${t.effectiveFrom} <= ${t.effectiveTo}`),
    check(
      'availability_windows_time_grid_chk',
      sql`${onTimeGrid(t.startTime)} AND ${onTimeGrid(t.endTime)}`,
    ),
  ],
);

export const fixedBlocks = pgTable(
  'fixed_blocks',
  {
    id: id(),
    userId: userId(),
    title: varchar({ length: 60 }).notNull(),
    category: fixedBlockCategoryEnum().notNull(),
    weekdays: weekdayEnum().array().notNull(),
    startTime: time().notNull(),
    endTime: time().notNull(),
    effectiveFrom: date(),
    effectiveTo: date(),
    color: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('fixed_blocks_user_id_idx').on(t.userId),
    check('fixed_blocks_title_chk', sql`length(trim(${t.title})) > 0`),
    check(
      'fixed_blocks_weekdays_chk',
      sql`cardinality(${t.weekdays}) >= 1 AND array_position(${t.weekdays}, NULL) IS NULL`,
    ),
    check('fixed_blocks_effective_dates_chk', sql`${t.effectiveFrom} <= ${t.effectiveTo}`),
  ],
);

export const flexibleBlocks = pgTable(
  'flexible_blocks',
  {
    id: id(),
    userId: userId(),
    title: varchar({ length: 60 }).notNull(),
    category: flexibleBlockCategoryEnum().notNull(),
    durationMinutes: integer().notNull(),
    timesPerWeek: integer().notNull(),
    allowedWeekdays: weekdayEnum()
      .array()
      .notNull()
      .default([...WEEKDAYS]),
    windowStart: time().notNull().default(FLEXIBLE_DEFAULT_WINDOW.windowStart),
    windowEnd: time().notNull().default(FLEXIBLE_DEFAULT_WINDOW.windowEnd),
    color: text().notNull(),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('flexible_blocks_user_id_is_active_idx').on(t.userId, t.isActive),
    unique('flexible_blocks_id_user_id_uq').on(t.id, t.userId),
    check('flexible_blocks_title_chk', sql`length(trim(${t.title})) > 0`),
    check(
      'flexible_blocks_duration_minutes_chk',
      sql`${t.durationMinutes} BETWEEN 15 AND 480 AND mod(${t.durationMinutes}, ${SCHEDULING_STEP_MINUTES}) = 0`.inlineParams(),
    ),
    check('flexible_blocks_times_per_week_chk', sql`${t.timesPerWeek} BETWEEN 1 AND 14`),
    check('flexible_blocks_weekdays_chk', sql`array_position(${t.allowedWeekdays}, NULL) IS NULL`),
  ],
);

export const flexiblePlacements = pgTable(
  'flexible_placements',
  {
    id: id(),
    userId: userId(),
    flexibleBlockId: uuid().notNull(),
    weekStart: date().notNull(),
    occurrence: integer().notNull(),
    startsAt: instant(),
    endsAt: instant(),
    placedBy: flexiblePlacementSourceEnum().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('flexible_placements_user_id_starts_at_idx').on(t.userId, t.startsAt),
    foreignKey({
      name: 'flexible_placements_block_owner_fk',
      columns: [t.flexibleBlockId, t.userId],
      foreignColumns: [flexibleBlocks.id, flexibleBlocks.userId],
    }).onDelete('cascade'),
    uniqueIndex('flexible_placements_block_week_occurrence_uq').on(
      t.flexibleBlockId,
      t.weekStart,
      t.occurrence,
    ),
    check('flexible_placements_occurrence_chk', sql`${t.occurrence} BETWEEN 1 AND 14`),
    check(
      'flexible_placements_time_chk',
      sql`(${t.startsAt} IS NULL) = (${t.endsAt} IS NULL) AND (${t.startsAt} IS NULL OR ${t.endsAt} > ${t.startsAt})`,
    ),
  ],
);

export const taskBlocksRelations = relations(taskBlocks, ({ one }) => ({
  user: one(users, { fields: [taskBlocks.userId], references: [users.id] }),
  task: one(tasks, { fields: [taskBlocks.taskId], references: [tasks.id] }),
  focusSession: one(focusSessions, {
    fields: [taskBlocks.focusSessionId],
    references: [focusSessions.id],
    relationName: 'blockFocusSession',
  }),
}));
export const calendarEventsRelations = relations(calendarEvents, ({ one }) => ({
  user: one(users, { fields: [calendarEvents.userId], references: [users.id] }),
}));
export const availabilityWindowsRelations = relations(availabilityWindows, ({ one }) => ({
  user: one(users, { fields: [availabilityWindows.userId], references: [users.id] }),
}));
export const fixedBlocksRelations = relations(fixedBlocks, ({ one }) => ({
  user: one(users, { fields: [fixedBlocks.userId], references: [users.id] }),
}));
export const flexibleBlocksRelations = relations(flexibleBlocks, ({ one, many }) => ({
  user: one(users, { fields: [flexibleBlocks.userId], references: [users.id] }),
  placements: many(flexiblePlacements),
}));
export const flexiblePlacementsRelations = relations(flexiblePlacements, ({ one }) => ({
  user: one(users, { fields: [flexiblePlacements.userId], references: [users.id] }),
  block: one(flexibleBlocks, {
    fields: [flexiblePlacements.flexibleBlockId],
    references: [flexibleBlocks.id],
  }),
}));
