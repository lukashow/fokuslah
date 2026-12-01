import { relations, sql } from 'drizzle-orm';
import { check, date, integer, pgTable, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, updatedAt } from './_columns';
import { users } from './users';

const common = () => ({
  id: id(),
  userId: uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  localDate: date().notNull(),
  focusSeconds: integer().notNull().default(0),
  productiveSeconds: integer().notNull().default(0),
  violationSeconds: integer().notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
export const dailyStats = pgTable(
  'daily_stats',
  {
    ...common(),
    sessionsCompleted: integer().notNull().default(0),
    sessionsAborted: integer().notNull().default(0),
    violationCount: integer().notNull().default(0),
    monitoredFocusSeconds: integer().notNull().default(0),
    monitoredProductiveSeconds: integer().notNull().default(0),
  },
  (t) => [
    uniqueIndex('daily_stats_user_id_local_date_uq').on(t.userId, t.localDate),
    check(
      'daily_stats_values_chk',
      sql`
 ${t.productiveSeconds} >= 0 AND ${t.violationSeconds} >= 0 AND ${t.focusSeconds} = ${t.productiveSeconds} + ${t.violationSeconds} AND
 ${t.sessionsCompleted} >= 0 AND ${t.sessionsAborted} >= 0 AND ${t.violationCount} >= 0 AND
 ${t.monitoredFocusSeconds} BETWEEN 0 AND ${t.focusSeconds} AND
 ${t.monitoredProductiveSeconds} BETWEEN 0 AND ${t.monitoredFocusSeconds}`,
    ),
  ],
);
export const hourlyStats = pgTable(
  'hourly_stats',
  {
    ...common(),
    hour: integer().notNull(),
    monitoredFocusSeconds: integer().notNull().default(0),
    monitoredProductiveSeconds: integer().notNull().default(0),
  },
  (t) => [
    uniqueIndex('hourly_stats_user_id_local_date_hour_uq').on(t.userId, t.localDate, t.hour),
    check('hourly_stats_hour_chk', sql`${t.hour} BETWEEN 0 AND 23`),
    check(
      'hourly_stats_seconds_chk',
      sql`${t.productiveSeconds} >= 0 AND ${t.violationSeconds} >= 0 AND ${t.focusSeconds} = ${t.productiveSeconds} + ${t.violationSeconds}`,
    ),
    check(
      'hourly_stats_monitored_chk',
      sql`${t.monitoredFocusSeconds} BETWEEN 0 AND ${t.focusSeconds} AND ${t.monitoredProductiveSeconds} BETWEEN 0 AND ${t.monitoredFocusSeconds}`,
    ),
  ],
);
export const dailyStatsRelations = relations(dailyStats, ({ one }) => ({
  user: one(users, { fields: [dailyStats.userId], references: [users.id] }),
}));
export const hourlyStatsRelations = relations(hourlyStats, ({ one }) => ({
  user: one(users, { fields: [hourlyStats.userId], references: [users.id] }),
}));
