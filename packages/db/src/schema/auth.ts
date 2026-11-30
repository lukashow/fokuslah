import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { authClientTypeEnum, userActionTokenPurposeEnum } from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { users } from './users';

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientType: authClientTypeEnum().notNull(),
    deviceLabel: text(),
    familyId: uuid().notNull(),
    refreshTokenHash: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    lastUsedAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
    revokedReason: text(),
    ipHash: text(),
    userAgent: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('auth_sessions_refresh_token_hash_uq').on(table.refreshTokenHash),
    index('auth_sessions_user_id_idx').on(table.userId),
    index('auth_sessions_family_id_idx').on(table.familyId),
  ],
);

export const authSessionRotations = pgTable(
  'auth_session_rotations',
  {
    id: id(),
    authSessionId: uuid()
      .notNull()
      .references(() => authSessions.id, { onDelete: 'cascade' }),
    tokenHash: text().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('auth_session_rotations_token_hash_uq').on(table.tokenHash),
    index('auth_session_rotations_created_at_idx').on(table.createdAt),
  ],
);

export const userActionTokens = pgTable(
  'user_action_tokens',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: userActionTokenPurposeEnum().notNull(),
    tokenHash: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    consumedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('user_action_tokens_token_hash_uq').on(table.tokenHash),
    index('user_action_tokens_user_id_purpose_idx').on(table.userId, table.purpose),
  ],
);
