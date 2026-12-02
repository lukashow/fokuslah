import { relations, sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  companionOfferCloseReasonEnum,
  deviceCapabilityEnum,
  devicePlatformEnum,
  deviceTypeEnum,
  pairingPurposeEnum,
} from '../enums';
import { createdAt, id, updatedAt } from './_columns';
// See auth.ts: `devices.auth_session_id` and `auth_sessions.device_id` form the
// mutual companion reference (CR-0013); Drizzle resolves both lazily.
// eslint-disable-next-line import-x/no-cycle
import { authSessions } from './auth';
import { focusSessions } from './session-links';
import { users } from './users';

const instant = () => timestamp({ withTimezone: true });
export const devices = pgTable(
  'devices',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: deviceTypeEnum().notNull(),
    platform: devicePlatformEnum().notNull(),
    installationId: uuid().notNull(),
    name: varchar({ length: 60 }).notNull(),
    appVersion: text().notNull(),
    osVersion: text(),
    fcmToken: text(),
    lastSeenAt: instant().notNull(),
    revokedAt: instant(),
    authSessionId: uuid().references(() => authSessions.id, { onDelete: 'set null' }),
    capabilities: deviceCapabilityEnum().array().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('devices_user_id_installation_id_uq').on(t.userId, t.installationId),
    index('devices_auth_session_id_idx').on(t.authSessionId),
    check('devices_name_chk', sql`length(trim(${t.name})) > 0`),
  ],
);

export const pairingCodes = pgTable(
  'pairing_codes',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: pairingPurposeEnum().notNull(),
    codeHash: text().notNull(),
    focusSessionId: uuid().references(() => focusSessions.id, { onDelete: 'cascade' }),
    expiresAt: instant().notNull(),
    consumedAt: instant(),
    consumedByDeviceId: uuid().references(() => devices.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('pairing_codes_code_hash_uq').on(t.codeHash),
    index('pairing_codes_expires_at_idx').on(t.expiresAt),
    index('pairing_codes_user_id_idx').on(t.userId),
    index('pairing_codes_focus_session_id_idx').on(t.focusSessionId),
    index('pairing_codes_consumed_by_device_id_idx').on(t.consumedByDeviceId),
    check('pairing_codes_expiry_chk', sql`${t.expiresAt} > ${t.createdAt}`),
  ],
);
/** CompanionOffer (domain-model §4.4, BR-PAIR-06): at most one open offer per user. */
export const companionOffers = pgTable(
  'companion_offers',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    focusSessionId: uuid().references(() => focusSessions.id, { onDelete: 'set null' }),
    expiresAt: instant().notNull(),
    acceptedByDeviceId: uuid().references(() => devices.id, { onDelete: 'set null' }),
    acceptedAt: instant(),
    closedReason: companionOfferCloseReasonEnum(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('companion_offers_user_id_idx').on(t.userId),
    index('companion_offers_focus_session_id_idx').on(t.focusSessionId),
    index('companion_offers_accepted_by_device_id_idx').on(t.acceptedByDeviceId),
    index('companion_offers_expires_at_idx').on(t.expiresAt),
    uniqueIndex('companion_offers_one_open_per_user_uq')
      .on(t.userId)
      .where(sql`${t.closedReason} IS NULL`),
    check('companion_offers_expiry_chk', sql`${t.expiresAt} > ${t.createdAt}`),
    check(
      'companion_offers_accept_chk',
      sql`${t.acceptedAt} IS NULL OR ${t.closedReason} = 'ACCEPTED'`,
    ),
  ],
);

export const devicesRelations = relations(devices, ({ one }) => ({
  user: one(users, { fields: [devices.userId], references: [users.id] }),
  authSession: one(authSessions, {
    fields: [devices.authSessionId],
    references: [authSessions.id],
  }),
}));
export const pairingCodesRelations = relations(pairingCodes, ({ one }) => ({
  user: one(users, { fields: [pairingCodes.userId], references: [users.id] }),
  session: one(focusSessions, {
    fields: [pairingCodes.focusSessionId],
    references: [focusSessions.id],
  }),
  consumedByDevice: one(devices, {
    fields: [pairingCodes.consumedByDeviceId],
    references: [devices.id],
  }),
}));
