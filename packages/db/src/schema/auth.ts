import type { FirebaseLinkMethod } from '@fokuslah/schemas';
import { relations, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { authClientTypeEnum, userActionTokenPurposeEnum } from '../enums';
import { createdAt, id, updatedAt } from './_columns';
import { users } from './users';
import { focusSessions } from './session-links';
// `auth_sessions.device_id` and `devices.auth_session_id` reference each other
// (CR-0013, domain-model §4.4). Drizzle resolves both sides lazily at DDL build
// time, so the mutual import is safe; the cycle rule cannot see the callbacks.
// eslint-disable-next-line import-x/no-cycle
import { devices } from './devices';

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientType: authClientTypeEnum().notNull(),
    focusSessionId: uuid(),
    /** Camera companion only: the Android device whose accepted offer created it (CR-0013). */
    deviceId: uuid().references((): AnyPgColumn => devices.id, { onDelete: 'set null' }),
    deviceLabel: text(),
    familyId: uuid().notNull(),
    refreshTokenHash: text().notNull(),
    firebaseAuthenticatedAt: timestamp({ withTimezone: true }),
    verifiedFirebaseMethod: text().$type<FirebaseLinkMethod>(),
    legacyPasswordVerifiedAt: timestamp({ withTimezone: true }),
    legacyPasswordProofVersion: text(),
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
    index('auth_sessions_focus_session_owner_idx').on(table.focusSessionId, table.userId),
    foreignKey({
      name: 'auth_sessions_focus_session_owner_fk',
      columns: [table.focusSessionId, table.userId],
      foreignColumns: [focusSessions.id, focusSessions.userId],
    }).onDelete('cascade'),
    check(
      'auth_sessions_companion_scope_chk',
      sql`${table.focusSessionId} IS NULL OR ${table.clientType} = 'CAMERA_COMPANION'`,
    ),
    index('auth_sessions_device_id_idx').on(table.deviceId),
    check(
      'auth_sessions_device_scope_chk',
      sql`${table.deviceId} IS NULL OR ${table.clientType} = 'CAMERA_COMPANION'`,
    ),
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

export const authMailboxLinkAttempts = pgTable(
  'auth_mailbox_link_attempts',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    email: text().notNull(),
    firebaseUid: text().notNull(),
    method: text().$type<FirebaseLinkMethod>().notNull(),
    providerSubject: text(),
    confirmationHash: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    claimedAt: timestamp({ withTimezone: true }),
    finalizedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('auth_mailbox_link_attempts_hash_uq').on(table.confirmationHash),
    index('auth_mailbox_link_attempts_owner_idx').on(table.userId),
    index('auth_mailbox_link_attempts_expiry_idx').on(table.expiresAt),
    check(
      'auth_mailbox_link_attempts_subject_chk',
      sql`(${table.method} = 'password' AND ${table.providerSubject} IS NULL)
        OR (${table.method} IN ('google.com', 'github.com') AND ${table.providerSubject} IS NOT NULL)`,
    ),
    check(
      'auth_mailbox_link_attempts_state_chk',
      sql`${table.finalizedAt} IS NULL OR
        (${table.claimedAt} IS NOT NULL AND ${table.finalizedAt} >= ${table.claimedAt})`,
    ),
  ],
);

export const authSessionsRelations = relations(authSessions, ({ one, many }) => ({
  user: one(users, { fields: [authSessions.userId], references: [users.id] }),
  focusSession: one(focusSessions, {
    fields: [authSessions.focusSessionId, authSessions.userId],
    references: [focusSessions.id, focusSessions.userId],
  }),
  rotations: many(authSessionRotations),
}));
export const authSessionRotationsRelations = relations(authSessionRotations, ({ one }) => ({
  authSession: one(authSessions, {
    fields: [authSessionRotations.authSessionId],
    references: [authSessions.id],
  }),
}));
export const userActionTokensRelations = relations(userActionTokens, ({ one }) => ({
  user: one(users, { fields: [userActionTokens.userId], references: [users.id] }),
}));
