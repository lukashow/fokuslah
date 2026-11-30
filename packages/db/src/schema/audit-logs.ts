import type { AuditDetails } from '@fokuslah/schemas';
import { relations } from 'drizzle-orm';
import { index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id } from './_columns';
import { users } from './users';

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: id(),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    actorRole: text().notNull(),
    action: text().notNull(),
    entity: text().notNull(),
    entityId: uuid(),
    details: jsonb().$type<AuditDetails>(),
    ipHash: text(),
    createdAt: createdAt(),
  },
  (table) => [
    index('audit_logs_user_id_created_at_idx').on(table.userId, table.createdAt),
    index('audit_logs_action_created_at_idx').on(table.action, table.createdAt),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;
export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, { fields: [auditLogs.userId], references: [users.id] }),
}));
export type NewAuditLog = typeof auditLogs.$inferInsert;
