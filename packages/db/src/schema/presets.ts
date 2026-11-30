import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { distractionCategoryEnum, presetKindEnum } from '../enums';
import { createdAt, id, updatedAt } from './_columns';

export const presets = pgTable(
  'presets',
  {
    id: id(),
    key: text().notNull(),
    kind: presetKindEnum().notNull(),
    nameKey: text().notNull(),
    category: distractionCategoryEnum(),
    items: text().array().notNull(),
    isActive: boolean().notNull().default(true),
    sortOrder: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('presets_key_uq').on(t.key),
    index('presets_kind_active_idx').on(t.kind, t.isActive),
    check('presets_key_chk', sql`${t.key} ~ '^[a-z0-9-]{3,50}$'`),
    check('presets_items_limit_chk', sql`cardinality(${t.items}) <= 500`),
  ],
);
