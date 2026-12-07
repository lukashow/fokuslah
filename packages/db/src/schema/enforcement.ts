import { DEFAULT_WEB_ENFORCEMENT_SETTINGS } from '@fokuslah/shared';
import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  androidNotificationSuppressionModeEnum,
  enforcementOverrideKindEnum,
  webStrategyEnum,
} from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { devices } from './devices';
import { presets } from './presets';
import { focusSessions } from './session-links';
import { users } from './users';

export const enforcementSettings = pgTable('enforcement_settings', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  focusModeEnabled: boolean().notNull().default(DEFAULT_WEB_ENFORCEMENT_SETTINGS.focusModeEnabled),
  webStrategy: webStrategyEnum().notNull().default('BLOCKLIST'),
  androidFocusEnabled: boolean().notNull().default(false),
  dailyAccountabilityEnabled: boolean().notNull().default(false),
  androidDailyEnabled: boolean().notNull().default(false),
  suppressNotifications: boolean().notNull().default(true),
  notificationSuppressionMode: androidNotificationSuppressionModeEnum()
    .notNull()
    .default('BLOCKED_APPS'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
export const androidAppRules = pgTable(
  'android_app_rules',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    packageName: text().notNull(),
    label: text().notNull(),
    blockDuringFocus: boolean().notNull().default(false),
    blockBeforeDailyGoal: boolean().notNull().default(false),
    presetId: uuid().references(() => presets.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('android_app_rules_user_id_package_name_uq').on(t.userId, t.packageName),
    index('android_app_rules_preset_id_idx').on(t.presetId),
    check('android_app_rules_package_name_chk', sql`length(trim(${t.packageName})) > 0`),
    check('android_app_rules_label_chk', sql`length(trim(${t.label})) > 0`),
  ],
);
export const webAllowlistEntries = pgTable(
  'web_allowlist_entries',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    domain: text().notNull(),
    presetId: uuid().references(() => presets.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('web_allowlist_entries_user_id_domain_uq').on(t.userId, t.domain),
    index('web_allowlist_entries_preset_id_idx').on(t.presetId),
  ],
);
export const enforcementOverrides = pgTable(
  'enforcement_overrides',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: enforcementOverrideKindEnum().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    focusSessionId: uuid().references(() => focusSessions.id, { onDelete: 'set null' }),
    deviceId: uuid().references(() => devices.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('enforcement_overrides_user_id_started_at_idx').on(t.userId, t.startedAt),
    index('enforcement_overrides_focus_session_id_idx').on(t.focusSessionId),
    index('enforcement_overrides_device_id_idx').on(t.deviceId),
    check('enforcement_overrides_interval_chk', sql`${t.endsAt} > ${t.startedAt}`),
  ],
);
export const enforcementSettingsRelations = relations(enforcementSettings, ({ one }) => ({
  user: one(users, { fields: [enforcementSettings.userId], references: [users.id] }),
}));
export const webAllowlistEntriesRelations = relations(webAllowlistEntries, ({ one }) => ({
  user: one(users, { fields: [webAllowlistEntries.userId], references: [users.id] }),
  preset: one(presets, { fields: [webAllowlistEntries.presetId], references: [presets.id] }),
}));
export const androidAppRulesRelations = relations(androidAppRules, ({ one }) => ({
  user: one(users, { fields: [androidAppRules.userId], references: [users.id] }),
  preset: one(presets, { fields: [androidAppRules.presetId], references: [presets.id] }),
}));
export const enforcementOverridesRelations = relations(enforcementOverrides, ({ one }) => ({
  user: one(users, { fields: [enforcementOverrides.userId], references: [users.id] }),
  session: one(focusSessions, {
    fields: [enforcementOverrides.focusSessionId],
    references: [focusSessions.id],
  }),
  device: one(devices, { fields: [enforcementOverrides.deviceId], references: [devices.id] }),
}));
