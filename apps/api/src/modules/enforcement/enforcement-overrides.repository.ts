import { and, count, eq, sql } from 'drizzle-orm';
import { auditLogs, enforcementOverrides, focusSessions, userPreferences } from '@fokuslah/db';
import type { UserRole } from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import type { EnforcementTx } from './enforcement-writes.repository';

export async function overridePreferences(tx: EnforcementTx, userId: string) {
  const [row] = await tx
    .select({ locale: userPreferences.locale, timezone: userPreferences.timezone })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .for('share');
  if (!row) throw new AppException('NOT_FOUND');
  return row;
}

export async function emergencyCount(
  tx: EnforcementTx,
  userId: string,
  timezone: string,
  now: Date,
) {
  // Count by the owner's civil day (not UTC date or the previous 24 hours).
  const localDate = sql`timezone(${timezone}::text, ${now.toISOString()}::timestamptz)::date`;
  const [row] = await tx
    .select({ used: count() })
    .from(enforcementOverrides)
    .where(
      and(
        eq(enforcementOverrides.userId, userId),
        eq(enforcementOverrides.kind, 'EMERGENCY_UNLOCK'),
        sql`${enforcementOverrides.startedAt} >= ${localDate}::timestamp AT TIME ZONE ${timezone}::text`,
        sql`${enforcementOverrides.startedAt} < (${localDate} + 1)::timestamp AT TIME ZONE ${timezone}::text`,
      ),
    );
  return row?.used ?? 0;
}

export async function insertOverride(
  tx: EnforcementTx,
  userId: string,
  focusSessionId: string | null,
  kind: typeof enforcementOverrides.$inferSelect.kind,
  now: Date,
  minutes: number,
) {
  const [row] = await tx
    .insert(enforcementOverrides)
    .values({
      userId,
      kind,
      focusSessionId,
      startedAt: now,
      endsAt: new Date(+now + minutes * 60_000),
      createdAt: now,
    })
    .returning({ id: enforcementOverrides.id });
  if (!row) throw new AppException('INTERNAL_ERROR');
  return row.id;
}

export async function markAndAuditEmergency(
  tx: EnforcementTx,
  userId: string,
  role: UserRole,
  overrideId: string,
  sessionId: string | null,
  now: Date,
) {
  if (sessionId)
    await tx
      .update(focusSessions)
      .set({ hadOverride: true, updatedAt: now })
      .where(and(eq(focusSessions.id, sessionId), eq(focusSessions.userId, userId)));
  // No phrase, domain, raw request, device inventory or IP belongs in the audit record.
  await tx
    .insert(auditLogs)
    .values({
      userId,
      actorRole: role,
      action: 'ENFORCEMENT_EMERGENCY_UNLOCK',
      entity: 'ENFORCEMENT_OVERRIDE',
      entityId: overrideId,
      createdAt: now,
    });
}
