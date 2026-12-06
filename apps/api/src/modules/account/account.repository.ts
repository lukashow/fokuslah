import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, gte, inArray, isNotNull, isNull, lt, ne, or } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import {
  aiUsage,
  auditLogs,
  authSessionRotations,
  authSessions,
  availabilityWindows,
  calendarEvents,
  calibrationProfiles,
  companionOffers,
  dailyStats,
  dataExports,
  devices,
  distractionEvents,
  distractionTargets,
  enforcementOverrides,
  enforcementSettings,
  fixedBlocks,
  flexibleBlocks,
  flexiblePlacements,
  focusSessionEvents,
  focusSessionTasks,
  focusSessions,
  goalAchievements,
  habitCheckIns,
  habits,
  hourlyStats,
  hydrationLogs,
  notifications,
  pairingCodes,
  productivityGoals,
  pushSubscriptions,
  screenChecks,
  storedObjects,
  taskBlocks,
  tasks,
  userActionTokens,
  userPreferences,
  users,
  webAllowlistEntries,
  type Database,
} from '@fokuslah/db';
import { DB } from '../../infrastructure/database/database.module';
import {
  ACCOUNT_DELETION_GRACE_DAYS,
  AUDIT_LOG_RETENTION_MONTHS,
  AUTH_SESSION_RETENTION_DAYS,
  EVENT_RETENTION_MONTHS,
  NOTIFICATION_RETENTION_DAYS,
  PAIRING_RETENTION_DAYS,
  TOKEN_RETENTION_DAYS,
  UNVERIFIED_ACCOUNT_PURGE_DAYS,
} from '@fokuslah/shared';

type OwnedTable = PgTable & { userId: PgColumn };
export type AccountUserRow = typeof users.$inferSelect;

/** Hard-deletion order is handled by the users FK cascade; files are returned for the caller. */
@Injectable()
export class AccountRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findUser(userId: string): Promise<AccountUserRow | undefined> {
    const [row] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
    return row;
  }

  async insertAudit(userId: string, action: string, entityId: string): Promise<void> {
    await this.db.insert(auditLogs).values({
      userId,
      actorRole: 'USER',
      action,
      entity: 'USER',
      entityId,
    });
  }

  async timezone(userId: string): Promise<string | undefined> {
    const [row] = await this.db
      .select({ timezone: userPreferences.timezone })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row?.timezone;
  }

  async setStatus(
    userId: string,
    status: 'ACTIVE' | 'PENDING_DELETION',
    deletionRequestedAt: Date | null,
  ): Promise<void> {
    await this.db.update(users).set({ status, deletionRequestedAt }).where(eq(users.id, userId));
  }

  async markFirebaseDeletionPending(
    userId: string,
    sessionId: string,
    now: Date,
    consumeProof: () => Promise<boolean>,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      // Lock the owner first, then the session, so revocation cannot race proof consumption.
      const [owner] = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.id, userId),
            eq(users.status, 'ACTIVE'),
            isNotNull(users.firebaseUid),
            isNull(users.passwordHash),
          ),
        )
        .for('update');
      if (!owner) return false;
      const [session] = await tx
        .select({ id: authSessions.id })
        .from(authSessions)
        .where(
          and(
            eq(authSessions.id, sessionId),
            eq(authSessions.userId, userId),
            eq(authSessions.clientType, 'WEB'),
            isNull(authSessions.revokedAt),
            gt(authSessions.expiresAt, now),
          ),
        )
        .for('update');
      if (!session || !(await consumeProof())) return false;
      await tx
        .update(users)
        .set({ status: 'PENDING_DELETION', deletionRequestedAt: now })
        .where(eq(users.id, userId));
      return true;
    });
  }

  async revokeOtherSessions(
    userId: string,
    keepSessionId: string,
    reason: string,
    now: Date,
  ): Promise<string[]> {
    const rows = await this.db
      .update(authSessions)
      .set({ revokedAt: now, revokedReason: reason, updatedAt: now })
      .where(
        and(
          eq(authSessions.userId, userId),
          isNull(authSessions.revokedAt),
          // Keep the caller signed in so the pending-deletion banner can be shown.
          ne(authSessions.id, keepSessionId),
        ),
      )
      .returning({ id: authSessions.id });
    return rows.map((row) => row.id);
  }

  async revokeDevices(userId: string, now: Date): Promise<void> {
    await this.db
      .update(devices)
      .set({ revokedAt: now, updatedAt: now })
      .where(and(eq(devices.userId, userId), isNull(devices.revokedAt)));
  }

  async listExports(userId: string) {
    return this.db
      .select()
      .from(dataExports)
      .where(eq(dataExports.userId, userId))
      .orderBy(dataExports.createdAt);
  }

  async createExport(userId: string) {
    const [row] = await this.db
      .insert(dataExports)
      .values({ userId, status: 'QUEUED' })
      .returning();
    if (!row) throw new Error('Data export insert returned no row');
    return row;
  }

  async markExportReady(id: string, storedObjectId: string, expiresAt: Date) {
    const [row] = await this.db
      .update(dataExports)
      .set({ status: 'READY', storedObjectId, expiresAt, updatedAt: new Date() })
      .where(eq(dataExports.id, id))
      .returning();
    return row;
  }

  async markExportFailed(id: string) {
    await this.db
      .update(dataExports)
      .set({ status: 'FAILED', updatedAt: new Date() })
      .where(eq(dataExports.id, id));
  }

  async findExport(userId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(dataExports)
      .where(and(eq(dataExports.userId, userId), eq(dataExports.id, id)))
      .limit(1);
    return row;
  }

  async expireExport(id: string) {
    await this.db
      .update(dataExports)
      .set({ status: 'EXPIRED', updatedAt: new Date() })
      .where(eq(dataExports.id, id));
  }

  private async ownedRows<T extends OwnedTable>(table: T, userId: string) {
    return this.db.select().from(table).where(eq(table.userId, userId));
  }

  /** BR-DATA-04: every owned entity, with credentials and token hashes removed. */
  async exportAvatarId(userId: string) {
    const [row] = await this.db
      .select({ id: users.profileAvatarId })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return row?.id;
  }

  async exportData(userId: string): Promise<Record<string, unknown>> {
    const [account] = await this.db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        pronouns: users.pronouns,
        profileStatus: users.profileStatus,
        userCategory: users.userCategory,
        focusAims: users.focusAims,
        role: users.role,
        status: users.status,
        createdAt: users.createdAt,
        emailVerifiedAt: users.emailVerifiedAt,
        lastActiveAt: users.lastActiveAt,
        deletionRequestedAt: users.deletionRequestedAt,
        onboardingCompletedAt: users.onboardingCompletedAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const habitIds = await this.db
      .select({ id: habits.id })
      .from(habits)
      .where(eq(habits.userId, userId));
    const sessionIds = await this.db
      .select({ id: focusSessions.id })
      .from(focusSessions)
      .where(eq(focusSessions.userId, userId));
    const [preferences] = await this.db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    const [sessions, tokens, audits] = await Promise.all([
      this.db
        .select({
          id: authSessions.id,
          clientType: authSessions.clientType,
          deviceLabel: authSessions.deviceLabel,
          familyId: authSessions.familyId,
          expiresAt: authSessions.expiresAt,
          lastUsedAt: authSessions.lastUsedAt,
          revokedAt: authSessions.revokedAt,
          revokedReason: authSessions.revokedReason,
          ipHash: authSessions.ipHash,
          userAgent: authSessions.userAgent,
          createdAt: authSessions.createdAt,
        })
        .from(authSessions)
        .where(eq(authSessions.userId, userId)),
      this.db
        .select({
          id: userActionTokens.id,
          purpose: userActionTokens.purpose,
          expiresAt: userActionTokens.expiresAt,
          consumedAt: userActionTokens.consumedAt,
          createdAt: userActionTokens.createdAt,
        })
        .from(userActionTokens)
        .where(eq(userActionTokens.userId, userId)),
      this.db
        .select({
          id: auditLogs.id,
          actorRole: auditLogs.actorRole,
          action: auditLogs.action,
          entity: auditLogs.entity,
          entityId: auditLogs.entityId,
          details: auditLogs.details,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(eq(auditLogs.userId, userId)),
    ]);
    const [habitEntries, sessionEvents, sessionTasks] = await Promise.all([
      habitIds.length
        ? this.db
            .select()
            .from(habitCheckIns)
            .where(
              inArray(
                habitCheckIns.habitId,
                habitIds.map((row) => row.id),
              ),
            )
        : [],
      sessionIds.length
        ? this.db
            .select()
            .from(focusSessionEvents)
            .where(
              inArray(
                focusSessionEvents.sessionId,
                sessionIds.map((row) => row.id),
              ),
            )
        : [],
      sessionIds.length
        ? this.db
            .select()
            .from(focusSessionTasks)
            .where(
              inArray(
                focusSessionTasks.sessionId,
                sessionIds.map((row) => row.id),
              ),
            )
        : [],
    ]);
    return {
      user: account ?? null,
      preferences: preferences ?? null,
      goals: await this.ownedRows(productivityGoals, userId),
      goalAchievements: await this.ownedRows(goalAchievements, userId),
      tasks: await this.ownedRows(tasks, userId),
      focusSessions: await this.ownedRows(focusSessions, userId),
      focusSessionEvents: sessionEvents,
      focusSessionTasks: sessionTasks,
      distractionEvents: await this.ownedRows(distractionEvents, userId),
      screenChecks: await this.ownedRows(screenChecks, userId),
      calibrationProfiles: await this.ownedRows(calibrationProfiles, userId),
      distractionTargets: await this.ownedRows(distractionTargets, userId),
      habits: await this.ownedRows(habits, userId),
      habitCheckIns: habitEntries,
      hydrationLogs: await this.ownedRows(hydrationLogs, userId),
      notifications: await this.ownedRows(notifications, userId),
      pushSubscriptions: await this.db
        .select({
          id: pushSubscriptions.id,
          userAgent: pushSubscriptions.userAgent,
          lastSuccessAt: pushSubscriptions.lastSuccessAt,
          failureCount: pushSubscriptions.failureCount,
          createdAt: pushSubscriptions.createdAt,
          updatedAt: pushSubscriptions.updatedAt,
        })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.userId, userId)),
      devices: await this.ownedRows(devices, userId),
      pairingCodes: await this.db
        .select({
          id: pairingCodes.id,
          purpose: pairingCodes.purpose,
          expiresAt: pairingCodes.expiresAt,
          consumedAt: pairingCodes.consumedAt,
          createdAt: pairingCodes.createdAt,
        })
        .from(pairingCodes)
        .where(eq(pairingCodes.userId, userId)),
      companionOffers: await this.ownedRows(companionOffers, userId),
      enforcementSettings: await this.ownedRows(enforcementSettings, userId),
      webAllowlistEntries: await this.ownedRows(webAllowlistEntries, userId),
      enforcementOverrides: await this.ownedRows(enforcementOverrides, userId),
      calendarEvents: await this.ownedRows(calendarEvents, userId),
      availabilityWindows: await this.ownedRows(availabilityWindows, userId),
      fixedBlocks: await this.ownedRows(fixedBlocks, userId),
      flexibleBlocks: await this.ownedRows(flexibleBlocks, userId),
      flexiblePlacements: await this.ownedRows(flexiblePlacements, userId),
      taskBlocks: await this.ownedRows(taskBlocks, userId),
      dailyStats: await this.ownedRows(dailyStats, userId),
      hourlyStats: await this.ownedRows(hourlyStats, userId),
      aiUsage: await this.ownedRows(aiUsage, userId),
      storedObjects: await this.ownedRows(storedObjects, userId),
      dataExports: await this.ownedRows(dataExports, userId),
      authSessions: sessions,
      authSessionRotations: await this.db
        .select({
          id: authSessionRotations.id,
          authSessionId: authSessionRotations.authSessionId,
          createdAt: authSessionRotations.createdAt,
        })
        .from(authSessionRotations)
        .where(
          inArray(
            authSessionRotations.authSessionId,
            sessions.map((session) => session.id),
          ),
        ),
      userActionTokens: tokens,
      auditLogs: audits,
    };
  }

  /** BR-DATA-02: nightly retention. Returns the number of affected rows. */
  async runRetention(now: Date): Promise<Record<string, number>> {
    const months12 = new Date(now);
    months12.setUTCMonth(months12.getUTCMonth() - EVENT_RETENTION_MONTHS);
    const days90 = new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 86_400_000);
    const day1 = new Date(now.getTime() - PAIRING_RETENTION_DAYS * 86_400_000);
    const days7 = new Date(now.getTime() - TOKEN_RETENTION_DAYS * 86_400_000);
    const days30 = new Date(now.getTime() - AUTH_SESSION_RETENTION_DAYS * 86_400_000);
    const months24 = new Date(now);
    months24.setUTCMonth(months24.getUTCMonth() - AUDIT_LOG_RETENTION_MONTHS);
    const counts: Record<string, number> = {};
    const count = (key: string, rows: { id: string }[]) => {
      counts[key] = rows.length;
    };
    count(
      'distractionEvents',
      await this.db
        .delete(distractionEvents)
        .where(lt(distractionEvents.startedAt, months12))
        .returning({ id: distractionEvents.id }),
    );
    count(
      'screenChecks',
      await this.db
        .delete(screenChecks)
        .where(lt(screenChecks.checkedAt, months12))
        .returning({ id: screenChecks.id }),
    );
    count(
      'focusSessionEvents',
      await this.db
        .delete(focusSessionEvents)
        .where(lt(focusSessionEvents.createdAt, months12))
        .returning({ id: focusSessionEvents.id }),
    );
    count(
      'notifications',
      await this.db
        .delete(notifications)
        .where(lt(notifications.createdAt, days90))
        .returning({ id: notifications.id }),
    );
    count(
      'pairingCodes',
      await this.db
        .delete(pairingCodes)
        .where(
          and(
            lt(pairingCodes.createdAt, day1),
            or(isNotNull(pairingCodes.consumedAt), lt(pairingCodes.expiresAt, now)),
          ),
        )
        .returning({ id: pairingCodes.id }),
    );
    count(
      'companionOffers',
      await this.db
        .delete(companionOffers)
        .where(
          and(
            lt(companionOffers.createdAt, day1),
            or(isNotNull(companionOffers.closedReason), lt(companionOffers.expiresAt, now)),
          ),
        )
        .returning({ id: companionOffers.id }),
    );
    count(
      'userActionTokens',
      await this.db
        .delete(userActionTokens)
        .where(lt(userActionTokens.createdAt, days7))
        .returning({ id: userActionTokens.id }),
    );
    count(
      'authSessions',
      await this.db
        .delete(authSessions)
        .where(
          and(
            lt(authSessions.createdAt, days30),
            or(isNotNull(authSessions.revokedAt), lt(authSessions.expiresAt, now)),
          ),
        )
        .returning({ id: authSessions.id }),
    );
    count(
      'auditLogs',
      await this.db
        .delete(auditLogs)
        .where(lt(auditLogs.createdAt, months24))
        .returning({ id: auditLogs.id }),
    );
    count(
      'taskBlocks',
      await this.db
        .delete(taskBlocks)
        .where(
          and(
            inArray(taskBlocks.status, ['MISSED', 'DONE', 'CANCELLED']),
            lt(taskBlocks.endsAt, months12),
          ),
        )
        .returning({ id: taskBlocks.id }),
    );
    count(
      'flexiblePlacements',
      await this.db
        .delete(flexiblePlacements)
        .where(lt(flexiblePlacements.startsAt, months12))
        .returning({ id: flexiblePlacements.id }),
    );
    return counts;
  }

  async cancelDeletionWithinGrace(userId: string, now: Date): Promise<boolean> {
    const [changed] = await this.db
      .update(users)
      .set({ status: 'ACTIVE', deletionRequestedAt: null, updatedAt: now })
      .where(
        and(
          eq(users.id, userId),
          eq(users.status, 'PENDING_DELETION'),
          gte(users.deletionRequestedAt, new Date(+now - ACCOUNT_DELETION_GRACE_DAYS * 86_400_000)),
        ),
      )
      .returning({ id: users.id });
    return Boolean(changed);
  }

  async purgeIfDue(
    userId: string,
    now: Date,
    deleteIdentity: (uid: string) => Promise<void>,
  ): Promise<boolean> {
    const due = or(
      and(
        eq(users.status, 'PENDING_DELETION'),
        lt(users.deletionRequestedAt, new Date(+now - ACCOUNT_DELETION_GRACE_DAYS * 86_400_000)),
      ),
      and(
        eq(users.status, 'PENDING_VERIFICATION'),
        lt(users.createdAt, new Date(+now - UNVERIFIED_ACCOUNT_PURGE_DAYS * 86_400_000)),
      ),
    );
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ firebaseUid: users.firebaseUid })
        .from(users)
        .where(and(eq(users.id, userId), due))
        .for('update');
      if (!row) return false;
      if (row.firebaseUid) await deleteIdentity(row.firebaseUid);
      await tx.delete(users).where(eq(users.id, userId));
      return true;
    });
  }

  async dueForPurge(now: Date): Promise<string[]> {
    const cutoff = new Date(now.getTime() - ACCOUNT_DELETION_GRACE_DAYS * 86_400_000);
    const rows = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.status, 'PENDING_DELETION'),
          isNotNull(users.deletionRequestedAt),
          lt(users.deletionRequestedAt, cutoff),
        ),
      );
    return rows.map((row) => row.id);
  }

  async unverifiedBefore(now: Date): Promise<string[]> {
    const cutoff = new Date(now.getTime() - UNVERIFIED_ACCOUNT_PURGE_DAYS * 86_400_000);
    const rows = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.status, 'PENDING_VERIFICATION'), lt(users.createdAt, cutoff)));
    return rows.map((row) => row.id);
  }

  async storedObjectIds(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ id: storedObjects.id })
      .from(storedObjects)
      .where(eq(storedObjects.userId, userId));
    return rows.map((row) => row.id);
  }

  async expireExports(
    now: Date,
  ): Promise<{ id: string; userId: string; storedObjectId: string | null }[]> {
    return this.db
      .update(dataExports)
      .set({ status: 'EXPIRED', updatedAt: now })
      .where(and(eq(dataExports.status, 'READY'), lt(dataExports.expiresAt, now)))
      .returning({
        id: dataExports.id,
        userId: dataExports.userId,
        storedObjectId: dataExports.storedObjectId,
      });
  }
}
