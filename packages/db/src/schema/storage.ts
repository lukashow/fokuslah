import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { dataExportStatusEnum, storedObjectPurposeEnum } from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { users } from './users';

export const storedObjects = pgTable(
  'stored_objects',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: storedObjectPurposeEnum().notNull(),
    sizeBytes: bigint({ mode: 'number' }).notNull(),
    mimeType: text().notNull(),
    sha256: text().notNull(),
    keyVersion: integer().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('stored_objects_user_idx').on(t.userId),
    index('stored_objects_deleted_idx').on(t.deletedAt),
    check('stored_objects_size_chk', sql`${t.sizeBytes} >= 0`),
    check('stored_objects_key_version_chk', sql`${t.keyVersion} between 0 and 255`),
    check('stored_objects_sha256_chk', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
  ],
);

export const dataExports = pgTable(
  'data_exports',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: dataExportStatusEnum().notNull().default('QUEUED'),
    storedObjectId: uuid().references(() => storedObjects.id, { onDelete: 'set null' }),
    expiresAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('data_exports_user_created_idx').on(t.userId, t.createdAt),
    uniqueIndex('data_exports_object_uq').on(t.storedObjectId),
  ],
);
export const storedObjectsRelations = relations(storedObjects, ({ one }) => ({
  user: one(users, { fields: [storedObjects.userId], references: [users.id] }),
}));
export const dataExportsRelations = relations(dataExports, ({ one }) => ({
  user: one(users, { fields: [dataExports.userId], references: [users.id] }),
  object: one(storedObjects, {
    fields: [dataExports.storedObjectId],
    references: [storedObjects.id],
  }),
}));
