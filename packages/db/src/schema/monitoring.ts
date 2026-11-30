import type {
  CalibrationGazeBounds,
  CalibrationHandSamples,
  CalibrationHeadBounds,
} from '@fokuslah/schemas';
import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  distractionCategoryEnum,
  distractionTargetTypeEnum,
  monitoringComponentEnum,
} from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { presets } from './presets';
import { users } from './users';

export const calibrationProfiles = pgTable(
  'calibration_profiles',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar({ length: 50 }).notNull(),
    deviceLabel: text(),
    algorithmVersion: integer().notNull(),
    components: monitoringComponentEnum().array().notNull(),
    headBounds: jsonb().$type<CalibrationHeadBounds>(),
    gazeBounds: jsonb().$type<CalibrationGazeBounds>(),
    handSamples: jsonb().$type<CalibrationHandSamples>(),
    isDefault: boolean().notNull().default(false),
    lastValidatedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('calibration_profiles_user_id_name_uq').on(t.userId, t.name),
    uniqueIndex('calibration_profiles_default_user_uq')
      .on(t.userId)
      .where(sql`${t.isDefault}`),
    check('calibration_profiles_name_chk', sql`length(trim(${t.name})) > 0`),
  ],
);

export const distractionTargets = pgTable(
  'distraction_targets',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: distractionTargetTypeEnum().notNull(),
    value: text().notNull(),
    category: distractionCategoryEnum().notNull(),
    presetId: uuid().references(() => presets.id, { onDelete: 'set null' }),
    blockInFocusMode: boolean().notNull().default(true),
    blockUntilDailyGoal: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('distraction_targets_user_id_type_value_uq').on(t.userId, t.type, t.value),
    index('distraction_targets_preset_id_idx').on(t.presetId),
    check(
      'distraction_targets_value_chk',
      sql`length(trim(${t.value})) > 0 AND (${t.type} <> 'APP_NAME' OR length(${t.value}) <= 60)`,
    ),
  ],
);

export const calibrationProfilesRelations = relations(calibrationProfiles, ({ one }) => ({
  user: one(users, { fields: [calibrationProfiles.userId], references: [users.id] }),
}));
export const distractionTargetsRelations = relations(distractionTargets, ({ one }) => ({
  user: one(users, { fields: [distractionTargets.userId], references: [users.id] }),
  preset: one(presets, { fields: [distractionTargets.presetId], references: [presets.id] }),
}));
