import type { UserPreferences } from '@fokuslah/schemas';
import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  goalPeriodEnum,
  localeEnum,
  themeEnum,
  userCategoryEnum,
  userRoleEnum,
  userStatusEnum,
  weekdayEnum,
} from '../enums';
import { createdAt, id, updatedAt } from './_columns';

export const users = pgTable(
  'users',
  {
    id: id(),
    email: text().notNull(),
    passwordHash: text().notNull(),
    displayName: text().notNull(),
    role: userRoleEnum().notNull().default('USER'),
    status: userStatusEnum().notNull().default('PENDING_VERIFICATION'),
    emailVerifiedAt: timestamp({ withTimezone: true }),
    userCategory: userCategoryEnum(),
    onboardingCompletedAt: timestamp({ withTimezone: true }),
    termsVersion: text().notNull(),
    termsAcceptedAt: timestamp({ withTimezone: true }).notNull(),
    deletionRequestedAt: timestamp({ withTimezone: true }),
    lastActiveAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('users_email_uq').on(table.email),
    index('users_status_deletion_requested_idx').on(table.status, table.deletionRequestedAt),
  ],
);

export const userPreferences = pgTable(
  'user_preferences',
  {
    userId: uuid()
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    locale: localeEnum().notNull().default('en'),
    timezone: text().notNull(),
    weekStartsOn: weekdayEnum().notNull().default('MONDAY'),
    theme: themeEnum().notNull().default('SYSTEM'),
    notificationSettings: jsonb().$type<UserPreferences['notificationSettings']>().notNull(),
    focusDefaults: jsonb().$type<UserPreferences['focusDefaults']>().notNull(),
    monitoringDefaults: jsonb().$type<UserPreferences['monitoringDefaults']>().notNull(),
    hydration: jsonb().$type<UserPreferences['hydration']>().notNull(),
    ambience: jsonb().$type<UserPreferences['ambience']>().notNull(),
    monitoringConsentAt: timestamp({ withTimezone: true }),
    screenConsentAt: timestamp({ withTimezone: true }),
    leaderboardOptIn: boolean().notNull().default(false),
    publicDisplayName: text(),
    shareFocusStatusInRooms: boolean().notNull().default(false),
    planning: jsonb().$type<UserPreferences['planning']>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('user_preferences_public_display_name_uq')
      .on(sql`lower(${table.publicDisplayName})`)
      .where(sql`${table.leaderboardOptIn} = true`),
  ],
);

export const productivityGoals = pgTable(
  'productivity_goals',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    period: goalPeriodEnum().notNull(),
    targetMinutes: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('productivity_goals_user_id_period_uq').on(table.userId, table.period),
    index('productivity_goals_user_id_idx').on(table.userId),
  ],
);

export const goalAchievements = pgTable(
  'goal_achievements',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    period: goalPeriodEnum().notNull(),
    periodStart: date().notNull(),
    targetMinutes: integer().notNull(),
    achievedAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('goal_achievements_user_id_period_period_start_uq').on(
      table.userId,
      table.period,
      table.periodStart,
    ),
    index('goal_achievements_user_id_idx').on(table.userId),
  ],
);
