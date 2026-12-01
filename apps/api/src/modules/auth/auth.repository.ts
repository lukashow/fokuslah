import type { Database } from '@fokuslah/db';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Inject, Injectable } from '@nestjs/common';
import {
  type AuthClientType,
  type Locale,
  type UserStatus,
  AUTH_RESEND_COOLDOWN_SECONDS,
} from '@fokuslah/shared';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { DB } from '../../infrastructure/database/database.module';
import { auditLogs, authSessionRotations, authSessions, userActionTokens, userPreferences, users } from '@fokuslah/db';

export interface CreateUserData {
  email: string;
  passwordHash: string;
  displayName: string;
  timezone: string;
  locale?: Locale;
  termsVersion: string;
  termsAcceptedAt: Date;
}

export interface CreateSessionData {
  userId: string;
  clientType: AuthClientType;
  familyId?: string;
  refreshTokenHash: string;
  expiresAt: Date;
  ipHash?: string;
  userAgent?: string;
}

export type AuthSessionRow = typeof authSessions.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type UserActionTokenRow = typeof userActionTokens.$inferSelect;

export interface AuditRow {
  userId?: string;
  actorRole: 'USER' | 'ADMIN' | 'SYSTEM';
  action: string;
  entity: string;
  entityId?: string;
  ipHash?: string;
}

@Injectable()
export class AuthRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findUserByEmail(email: string): Promise<UserRow | undefined> {
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    return user;
  }

  async findUserById(id: string): Promise<UserRow | undefined> {
    const [user] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return user;
  }

  /** UL-01: user + preferences in one transaction. Returns the created user. */
  async createUser(data: CreateUserData): Promise<UserRow> {
    return this.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          email: data.email,
          passwordHash: data.passwordHash,
          displayName: data.displayName,
          status: 'PENDING_VERIFICATION',
          termsVersion: data.termsVersion,
          termsAcceptedAt: data.termsAcceptedAt,
        })
        .returning();
      await tx.insert(userPreferences).values({
        userId: user.id,
        timezone: data.timezone,
        locale: data.locale ?? 'en',
        notificationSettings: DEFAULT_PREFERENCES.notificationSettings,
        focusDefaults: DEFAULT_PREFERENCES.focusDefaults,
        monitoringDefaults: DEFAULT_PREFERENCES.monitoringDefaults,
        hydration: DEFAULT_PREFERENCES.hydration,
        ambience: DEFAULT_PREFERENCES.ambience,
        planning: DEFAULT_PREFERENCES.planning,
      });
      return user;
    });
  }

  async createAuthSession(data: CreateSessionData): Promise<AuthSessionRow> {
    const [session] = await this.db
      .insert(authSessions)
      .values({
        userId: data.userId,
        clientType: data.clientType,
        familyId: data.familyId ?? crypto.randomUUID(),
        refreshTokenHash: data.refreshTokenHash,
        expiresAt: data.expiresAt,
        lastUsedAt: new Date(),
        ipHash: data.ipHash,
        userAgent: data.userAgent,
      })
      .returning();
    return session;
  }

  /** Locks the session row for the refresh transaction (architecture/auth.md §2.2). */
  async findSessionByRefreshHashForUpdate(
    tokenHash: string,
    tx: Parameters<Parameters<Database['transaction']>[0]>[0],
  ): Promise<AuthSessionRow | undefined> {
    const [session] = await tx
      .select()
      .from(authSessions)
      .where(eq(authSessions.refreshTokenHash, tokenHash))
      .for('update');
    return session;
  }

  async findRotationByTokenHash(tokenHash: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: authSessionRotations.id })
      .from(authSessionRotations)
      .where(eq(authSessionRotations.tokenHash, tokenHash))
      .limit(1);
    return row !== undefined;
  }

  async rotateRefreshToken(
    tx: Parameters<Parameters<Database['transaction']>[0]>[0],
    sessionId: string,
    oldTokenHash: string,
    newTokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await tx.insert(authSessionRotations).values({ authSessionId: sessionId, tokenHash: oldTokenHash });
    await tx
      .update(authSessions)
      .set({ refreshTokenHash: newTokenHash, expiresAt, lastUsedAt: new Date(), updatedAt: new Date() })
      .where(eq(authSessions.id, sessionId));
  }

  async revokeSessionsByFamily(familyId: string, reason: string): Promise<void> {
    await this.db
      .update(authSessions)
      .set({ revokedAt: new Date(), revokedReason: reason, updatedAt: new Date() })
      .where(and(eq(authSessions.familyId, familyId), isNull(authSessions.revokedAt)));
  }

  async revokeSession(sessionId: string, reason: string): Promise<void> {
    await this.db
      .update(authSessions)
      .set({ revokedAt: new Date(), revokedReason: reason, updatedAt: new Date() })
      .where(eq(authSessions.id, sessionId));
  }

  /** FR-AUTH-10: logout-all revokes every session of the user. */
  async revokeAllUserSessions(userId: string, reason: string): Promise<void> {
    await this.db
      .update(authSessions)
      .set({ revokedAt: new Date(), revokedReason: reason, updatedAt: new Date() })
      .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
  }

  async listActiveSessions(userId: string): Promise<AuthSessionRow[]> {
    return this.db
      .select()
      .from(authSessions)
      .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)))
      .orderBy(sql`${authSessions.lastUsedAt} desc`);
  }

  /** Ownership filter is part of the query itself (permissions.md §3). */
  async findSessionByIdForUser(userId: string, sessionId: string): Promise<AuthSessionRow | undefined> {
    const [session] = await this.db
      .select()
      .from(authSessions)
      .where(and(eq(authSessions.id, sessionId), eq(authSessions.userId, userId)))
      .limit(1);
    return session;
  }

  async insertActionToken(data: {
    userId: string;
    purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.db.insert(userActionTokens).values(data);
  }

  async findActionToken(
    tokenHash: string,
    purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET',
  ): Promise<UserActionTokenRow | undefined> {
    const [token] = await this.db
      .select()
      .from(userActionTokens)
      .where(and(eq(userActionTokens.tokenHash, tokenHash), eq(userActionTokens.purpose, purpose)))
      .limit(1);
    return token;
  }

  async consumeActionToken(tokenId: string): Promise<void> {
    await this.db
      .update(userActionTokens)
      .set({ consumedAt: new Date(), updatedAt: new Date() })
      .where(eq(userActionTokens.id, tokenId));
  }

  /** FR-AUTH-05: resending invalidates previous verification tokens. */
  async invalidateActionTokens(userId: string, purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET'): Promise<void> {
    await this.db
      .update(userActionTokens)
      .set({ consumedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(userActionTokens.userId, userId),
          eq(userActionTokens.purpose, purpose),
          isNull(userActionTokens.consumedAt),
        ),
      );
  }

  /** Count live verification tokens within the resend cooldown (FR-AUTH-05 part 1). */
  async recentVerificationTokens(userId: string, since: Date): Promise<number> {
    const rows = await this.db
      .select({ createdAt: userActionTokens.createdAt })
      .from(userActionTokens)
      .where(
        and(
          eq(userActionTokens.userId, userId),
          eq(userActionTokens.purpose, 'EMAIL_VERIFICATION'),
          sql`${userActionTokens.createdAt} >= ${since}`,
        ),
      );
    return rows.length;
  }

  async markUserVerified(userId: string, emailVerifiedAt: Date): Promise<void> {
    await this.db
      .update(users)
      .set({ emailVerifiedAt, status: 'ACTIVE' as UserStatus, updatedAt: emailVerifiedAt })
      .where(eq(users.id, userId));
  }

  async updateUserPassword(userId: string, passwordHash: string, now: Date): Promise<void> {
    await this.db
      .update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, userId));
  }

  async updateLastActiveAt(userId: string, now: Date): Promise<void> {
    await this.db
      .update(users)
      .set({ lastActiveAt: now, updatedAt: now })
      .where(eq(users.id, userId));
  }

  async insertAudit(row: AuditRow): Promise<void> {
    await this.db.insert(auditLogs).values({
      userId: row.userId,
      actorRole: row.actorRole,
      action: row.action,
      entity: row.entity,
      entityId: row.entityId,
      ipHash: row.ipHash,
    });
  }

  /** The resend daily limit window (FR-AUTH-05 part 2). */
  async countVerificationTokensSince(userId: string, since: Date): Promise<number> {
    return this.recentVerificationTokens(userId, since);
  }

  /** Cooldown helper used by the service; kept here for a single SQL shape. */
  resendCooldownSeconds(): number {
    return AUTH_RESEND_COOLDOWN_SECONDS;
  }
}
