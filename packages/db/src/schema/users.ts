import type { FirebaseApprovedMethods, ProfileStatus, UserPreferences } from '@fokuslah/schemas';
import { GOAL_TARGET_MINUTE_BOUNDS as bounds } from '@fokuslah/shared';
import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  type AnyPgColumn,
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
// Circular table references are resolved by Drizzle during schema construction.
import { storedObjects } from './storage';

const validGoal = (period: AnyPgColumn, target: AnyPgColumn) =>
  sql`
  CASE ${period}
    WHEN 'DAILY' THEN ${target} BETWEEN ${bounds.DAILY.min} AND ${bounds.DAILY.max}
    WHEN 'WEEKLY' THEN ${target} BETWEEN ${bounds.WEEKLY.min} AND ${bounds.WEEKLY.max}
    WHEN 'MONTHLY' THEN ${target} BETWEEN ${bounds.MONTHLY.min} AND ${bounds.MONTHLY.max}
    ELSE false END`.inlineParams();

export const users = pgTable(
  'users',
  {
    id: id(),
    email: text().notNull(),
    passwordHash: text(),
    signInTokenHash: text(),
    signInTokenFirebaseAuthenticatedAt: timestamp({ withTimezone: true }),
    firebaseUid: text(),
    firebaseApprovedMethods: jsonb().$type<FirebaseApprovedMethods>(),
    displayName: text().notNull(),
    pronouns: text(),
    profileStatus: jsonb().$type<ProfileStatus>(),
    profileAvatarId: uuid().references((): AnyPgColumn => storedObjects.id, {
      onDelete: 'set null',
    }),
    displayNameRequired: boolean().notNull().default(false),
    role: userRoleEnum().notNull().default('USER'),
    status: userStatusEnum().notNull().default('PENDING_VERIFICATION'),
    emailVerifiedAt: timestamp({ withTimezone: true }),
    userCategory: userCategoryEnum(),
    /** Onboarding §1: the outcomes the user picked (FOCUS_AIMS). */
    focusAims: text('focus_aims')
      .array()
      .notNull()
      .default(sql`ARRAY[]::text[]`),
    /** Furthest onboarding step reached; drives resume (user-lifecycle §2). */
    onboardingStep: text('onboarding_step'),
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
    uniqueIndex('users_firebase_uid_uq').on(table.firebaseUid),
    check(
      'users_auth_identity_chk',
      sql`${table.passwordHash} IS NOT NULL OR ${table.firebaseUid} IS NOT NULL`,
    ),
    check(
      'users_firebase_approved_methods_chk',
      sql`${table.firebaseApprovedMethods} IS NULL OR (${table.firebaseUid} IS NOT NULL AND jsonb_typeof(${table.firebaseApprovedMethods}) = 'object' AND ${table.firebaseApprovedMethods} <> '{}'::jsonb)`,
    ),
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
    monitoringConsentVersion: text(),
    screenConsentVersion: text(),
    browserEnrichmentConsentAt: timestamp({ withTimezone: true }),
    browserEnrichmentConsentVersion: text(),
    browserNudgesEnabled: boolean().notNull().default(false),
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
    check('productivity_goals_target_minutes_chk', validGoal(table.period, table.targetMinutes)),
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
    check('goal_achievements_target_minutes_chk', validGoal(table.period, table.targetMinutes)),
  ],
);

export const userPreferencesRelations = relations(userPreferences, ({ one }) => ({
  user: one(users, { fields: [userPreferences.userId], references: [users.id] }),
}));
export const productivityGoalsRelations = relations(productivityGoals, ({ one }) => ({
  user: one(users, { fields: [productivityGoals.userId], references: [users.id] }),
}));
export const goalAchievementsRelations = relations(goalAchievements, ({ one }) => ({
  user: one(users, { fields: [goalAchievements.userId], references: [users.id] }),
}));
