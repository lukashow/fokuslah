import { relations, sql } from 'drizzle-orm';
import { check, date, integer, pgTable, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { aiFeatureEnum } from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { users } from './users';

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    localDate: date().notNull(),
    feature: aiFeatureEnum().notNull(),
    count: integer().notNull().default(0),
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('ai_usage_user_day_feature_uq').on(t.userId, t.localDate, t.feature),
    check(
      'ai_usage_counters_chk',
      sql`${t.count} >= 0 and ${t.inputTokens} >= 0 and ${t.outputTokens} >= 0`,
    ),
  ],
);
export const aiUsageRelations = relations(aiUsage, ({ one }) => ({
  user: one(users, { fields: [aiUsage.userId], references: [users.id] }),
}));
