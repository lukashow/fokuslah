import type { Database } from '@fokuslah/db';
import { and, eq, gt, gte, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { Inject, Injectable } from '@nestjs/common';
import {
  type AuthClientType,
  type GoalPeriod,
  type Locale,
  type UserStatus,
} from '@fokuslah/shared';
import {
  DEFAULT_PREFERENCES,
  type FirebaseApprovedMethods,
  type FirebaseLinkMethod,
} from '@fokuslah/schemas';
import { DB } from '../../infrastructure/database/database.module';
import { mailboxLinkOwnerEligible, matchesMailboxLinkOwner } from './mailbox-linking.policy';
import {
  auditLogs,
  authMailboxLinkAttempts,
  authSessionRotations,
  authSessions,
  habits,
  productivityGoals,
  userActionTokens,
  userPreferences,
  users,
  waterHabitValues,
} from '@fokuslah/db';

export interface CreateUserData {
  email: string;
  passwordHash: string | null;
  firebaseUid?: string;
  firebaseApprovedMethods?: FirebaseApprovedMethods;
  displayName: string;
  displayNameRequired?: boolean;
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
  firebaseAuthenticatedAt?: Date;
  verifiedFirebaseMethod?: FirebaseLinkMethod;
  legacyPasswordVerifiedAt?: Date;
  legacyPasswordProofVersion?: string;
  expiresAt: Date;
  ipHash?: string;
  userAgent?: string;
}

export type AuthSessionRow = typeof authSessions.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type UserActionTokenRow = typeof userActionTokens.$inferSelect;
type MailboxLinkAttemptRow = typeof authMailboxLinkAttempts.$inferSelect;
type MailboxLinkAttemptInput = Pick<
  MailboxLinkAttemptRow,
  | 'userId'
  | 'email'
  | 'firebaseUid'
  | 'method'
  | 'providerSubject'
  | 'confirmationHash'
  | 'expiresAt'
>;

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

  async issueMailboxLink(data: MailboxLinkAttemptInput): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [owner] = await tx.select().from(users).where(eq(users.id, data.userId)).for('update');
      if (!owner || !matchesMailboxLinkOwner(owner, data)) return false;
      await tx.insert(authMailboxLinkAttempts).values(data);
      return true;
    });
  }

  /** Atomically consume a confirmation; a page view never calls this method. */
  async claimMailboxLink(
    confirmationHash: string,
    method: FirebaseLinkMethod,
    now: () => Date,
  ): Promise<MailboxLinkAttemptRow | undefined> {
    return this.db.transaction(async (tx) => {
      const [attempt] = await tx
        .select()
        .from(authMailboxLinkAttempts)
        .where(eq(authMailboxLinkAttempts.confirmationHash, confirmationHash))
        .limit(1);
      if (!attempt || attempt.method !== method || attempt.claimedAt !== null) return undefined;
      const [owner] = await tx
        .select()
        .from(users)
        .where(eq(users.id, attempt.userId))
        .for('update');
      if (!owner || !matchesMailboxLinkOwner(owner, attempt)) return undefined;
      const claimedAt = now();
      const [claimed] = await tx
        .update(authMailboxLinkAttempts)
        .set({ claimedAt })
        .where(
          and(
            eq(authMailboxLinkAttempts.id, attempt.id),
            isNull(authMailboxLinkAttempts.claimedAt),
            gt(authMailboxLinkAttempts.expiresAt, claimedAt),
          ),
        )
        .returning();
      return claimed;
    });
  }

  /** Hold the owner lock while the broker attaches and verifies the exact upstream identity. */
  async finalizeMailboxLink(
    claimId: string,
    ownerId: string,
    upstream: { uid: string; method: FirebaseLinkMethod; subject: string },
    now: () => Date,
    attachAndVerify: (owner: UserRow) => Promise<boolean>,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [owner] = await tx.select().from(users).where(eq(users.id, ownerId)).for('update');
      if (!owner || !mailboxLinkOwnerEligible(owner, upstream.method)) return false;
      const [attempt] = await tx
        .select()
        .from(authMailboxLinkAttempts)
        .where(
          and(eq(authMailboxLinkAttempts.id, claimId), eq(authMailboxLinkAttempts.userId, ownerId)),
        )
        .for('update');
      if (
        !attempt?.claimedAt ||
        attempt.finalizedAt ||
        attempt.expiresAt <= now() ||
        attempt.method !== upstream.method ||
        attempt.firebaseUid !== upstream.uid ||
        (upstream.method === 'password' ? upstream.uid : attempt.providerSubject) !==
          upstream.subject ||
        !matchesMailboxLinkOwner(owner, attempt)
      )
        return false;
      if (!(await attachAndVerify(owner))) return false;
      const finalizedAt = now();
      if (attempt.expiresAt <= finalizedAt) return false;
      await tx
        .update(users)
        .set({
          firebaseApprovedMethods: {
            ...owner.firebaseApprovedMethods,
            [upstream.method]: upstream.subject,
          },
          updatedAt: finalizedAt,
        })
        .where(eq(users.id, ownerId));
      await tx
        .update(authMailboxLinkAttempts)
        .set({ finalizedAt })
        .where(eq(authMailboxLinkAttempts.id, claimId));
      await tx.insert(auditLogs).values({
        userId: ownerId,
        actorRole: owner.role,
        action: 'AUTH_METHOD_LINKED',
        entity: 'USER',
        entityId: ownerId,
      });
      return true;
    });
  }

  async withFirebaseLinkOwner<T>(
    userId: string,
    sessionId: string,
    now: () => Date,
    apply: (
      user: UserRow,
      persist: (uid: string, methods: FirebaseApprovedMethods, audit?: boolean) => Promise<void>,
      session: Pick<
        AuthSessionRow,
        'verifiedFirebaseMethod' | 'legacyPasswordVerifiedAt' | 'legacyPasswordProofVersion'
      >,
    ) => T | Promise<T>,
  ): Promise<T | undefined> {
    return this.db.transaction(async (tx) => {
      const [user] = await tx
        .select()
        .from(users)
        .where(
          and(eq(users.id, userId), eq(users.status, 'ACTIVE'), isNotNull(users.emailVerifiedAt)),
        )
        .for('update')
        .limit(1);
      if (!user) return undefined;
      const [session] = await tx
        .select({
          id: authSessions.id,
          expiresAt: authSessions.expiresAt,
          verifiedFirebaseMethod: authSessions.verifiedFirebaseMethod,
          legacyPasswordVerifiedAt: authSessions.legacyPasswordVerifiedAt,
          legacyPasswordProofVersion: authSessions.legacyPasswordProofVersion,
        })
        .from(authSessions)
        .where(
          and(
            eq(authSessions.id, sessionId),
            eq(authSessions.userId, userId),
            eq(authSessions.clientType, 'WEB'),
            isNull(authSessions.revokedAt),
            gt(authSessions.expiresAt, now()),
          ),
        )
        .for('update')
        .limit(1);
      if (!session || session.expiresAt <= now()) return undefined;
      return apply(
        user,
        async (uid, methods, audit) => {
          await tx
            .update(users)
            .set({ firebaseUid: uid, firebaseApprovedMethods: methods, updatedAt: now() })
            .where(eq(users.id, userId));
          if (audit)
            await tx.insert(auditLogs).values({
              userId,
              actorRole: user.role,
              action: 'AUTH_METHOD_LINKED',
              entity: 'USER',
              entityId: userId,
            });
        },
        session,
      );
    });
  }

  async enrollFirebaseApprovedMethods(
    userId: string,
    uid: string,
    email: string,
    methods: FirebaseApprovedMethods,
    now: Date,
  ): Promise<UserRow | undefined> {
    const [user] = await this.db
      .update(users)
      .set({ firebaseApprovedMethods: methods, updatedAt: now })
      .where(
        and(
          eq(users.id, userId),
          eq(users.firebaseUid, uid),
          eq(users.email, email),
          isNotNull(users.emailVerifiedAt),
          ne(users.status, 'PENDING_VERIFICATION'),
          isNull(users.firebaseApprovedMethods),
        ),
      )
      .returning();
    return user;
  }

  async findUserByEmail(email: string): Promise<UserRow | undefined> {
    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    return user;
  }

  async rotateSignInToken(input: {
    userId: string;
    sessionId: string;
    firebaseUid: string | null;
    expectedHash: string | null;
    legacyPasswordHash: string | null;
    hash: string;
    firebaseAuthenticatedAt: Date | null;
    proofExpiresAt: Date;
    now: () => Date;
  }): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      // Lock in the same order as owner-approved linking: owner first, then session.
      const [owner] = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.id, input.userId),
            eq(users.status, 'ACTIVE'),
            input.expectedHash
              ? eq(users.signInTokenHash, input.expectedHash)
              : isNull(users.signInTokenHash),
            input.firebaseUid
              ? eq(users.firebaseUid, input.firebaseUid)
              : isNull(users.firebaseUid),
            input.legacyPasswordHash !== null
              ? eq(users.passwordHash, input.legacyPasswordHash)
              : undefined,
          ),
        )
        .for('update')
        .limit(1);
      if (!owner) return false;

      const [session] = await tx
        .select({ expiresAt: authSessions.expiresAt })
        .from(authSessions)
        .where(
          and(
            eq(authSessions.id, input.sessionId),
            eq(authSessions.userId, owner.id),
            eq(authSessions.clientType, 'WEB'),
            isNull(authSessions.revokedAt),
            gt(authSessions.expiresAt, input.now()),
          ),
        )
        .for('update')
        .limit(1);
      const now = input.now();
      if (!session || session.expiresAt <= now || input.proofExpiresAt < now) return false;
      await tx
        .update(users)
        .set({
          signInTokenHash: input.hash,
          signInTokenFirebaseAuthenticatedAt: input.firebaseAuthenticatedAt,
        })
        .where(eq(users.id, owner.id));
      return true;
    });
  }

  async findUserByFirebaseUid(uid: string): Promise<UserRow | undefined> {
    const [user] = await this.db.select().from(users).where(eq(users.firebaseUid, uid)).limit(1);
    return user;
  }

  async findUserById(id: string): Promise<UserRow | undefined> {
    const [user] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return user;
  }

  /** Status snapshot for the AccountStatusGuard cache. */
  async findUserStatus(id: string): Promise<string | undefined> {
    const [row] = await this.db
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return row?.status;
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
          displayNameRequired: data.displayNameRequired,
          firebaseUid: data.firebaseUid,
          firebaseApprovedMethods: data.firebaseApprovedMethods,
          status: data.firebaseUid ? 'ACTIVE' : 'PENDING_VERIFICATION',
          emailVerifiedAt: data.firebaseUid ? data.termsAcceptedAt : null,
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
      // FR-TLS-22: every new user starts with the seeded water habit.
      await tx.insert(habits).values({ ...waterHabitValues(), userId: user.id });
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
        firebaseAuthenticatedAt: data.firebaseAuthenticatedAt,
        verifiedFirebaseMethod: data.verifiedFirebaseMethod,
        legacyPasswordVerifiedAt: data.legacyPasswordVerifiedAt,
        legacyPasswordProofVersion: data.legacyPasswordProofVersion,
        expiresAt: data.expiresAt,
        lastUsedAt: new Date(),
        ipHash: data.ipHash,
        userAgent: data.userAgent,
      })
      .returning();
    return session;
  }

  /** Looks up the session row for a refresh token (no lock; rotation re-checks). */
  async findSessionByRefreshHash(tokenHash: string): Promise<AuthSessionRow | undefined> {
    const [session] = await this.db
      .select()
      .from(authSessions)
      .where(eq(authSessions.refreshTokenHash, tokenHash))
      .limit(1);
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

  async findFamilyByRotation(tokenHash: string): Promise<string | undefined> {
    const [row] = await this.db
      .select({ familyId: authSessions.familyId })
      .from(authSessionRotations)
      .innerJoin(authSessions, eq(authSessionRotations.authSessionId, authSessions.id))
      .where(eq(authSessionRotations.tokenHash, tokenHash))
      .limit(1);
    return row?.familyId;
  }

  /**
   * Rotates the session refresh hash (§2.2 step 5). Update-first: the
   * conditional update on the old hash is the atomic claim, so a concurrent
   * twin rotating the same token updates 0 rows and falls back to the grace
   * cache / reuse path instead of crashing on the rotation-unique index.
   * Returns false when the row was already rotated (concurrent winner).
   */
  async rotateSession(
    sessionId: string,
    oldTokenHash: string,
    newTokenHash: string,
    expiresAt: Date,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const updated = await tx
        .update(authSessions)
        .set({
          refreshTokenHash: newTokenHash,
          expiresAt,
          lastUsedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(authSessions.id, sessionId),
            eq(authSessions.refreshTokenHash, oldTokenHash),
            isNull(authSessions.revokedAt),
          ),
        )
        .returning({ id: authSessions.id });
      if (updated.length === 0) return false;
      // Only the winner records the old hash in the rotation history.
      await tx
        .insert(authSessionRotations)
        .values({ authSessionId: sessionId, tokenHash: oldTokenHash });
      return true;
    });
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

  /** FR-AUTH-10: logout-all revokes every session; returns the ids for socket teardown. */
  async revokeAllUserSessions(userId: string, reason: string): Promise<string[]> {
    const rows = await this.db
      .update(authSessions)
      .set({ revokedAt: new Date(), revokedReason: reason, updatedAt: new Date() })
      .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)))
      .returning({ id: authSessions.id });
    return rows.map((row) => row.id);
  }

  /** Goal periods drive the onboarding next step in the auth payload (FR-USR-07). */
  async listGoalPeriods(userId: string): Promise<GoalPeriod[]> {
    const rows = await this.db
      .select({ period: productivityGoals.period })
      .from(productivityGoals)
      .where(eq(productivityGoals.userId, userId));
    return rows.map((row) => row.period);
  }

  /** FR-USR-09: a password change keeps the current session and revokes the rest. */
  async revokeOtherUserSessions(
    userId: string,
    keepSessionId: string,
    reason: string,
  ): Promise<string[]> {
    const rows = await this.db
      .update(authSessions)
      .set({ revokedAt: new Date(), revokedReason: reason, updatedAt: new Date() })
      .where(
        and(
          eq(authSessions.userId, userId),
          isNull(authSessions.revokedAt),
          ne(authSessions.id, keepSessionId),
        ),
      )
      .returning({ id: authSessions.id });
    return rows.map((row) => row.id);
  }

  async listActiveSessions(userId: string): Promise<AuthSessionRow[]> {
    return this.db
      .select()
      .from(authSessions)
      .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)))
      .orderBy(sql`${authSessions.lastUsedAt} desc`);
  }

  /** Ownership filter is part of the query itself (permissions.md §3). */
  async findSessionByIdForUser(
    userId: string,
    sessionId: string,
  ): Promise<AuthSessionRow | undefined> {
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
  async invalidateActionTokens(
    userId: string,
    purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET',
  ): Promise<void> {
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
          gte(userActionTokens.createdAt, since),
          // FR-AUTH-05: only LIVE tokens count — invalidated ones must not
          // extend the cooldown (a resend marks its predecessors consumed).
          isNull(userActionTokens.consumedAt),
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
    await this.db.update(users).set({ passwordHash, updatedAt: now }).where(eq(users.id, userId));
  }

  async updateLastActiveAt(userId: string, now: Date): Promise<void> {
    await this.db
      .update(users)
      .set({ lastActiveAt: now, updatedAt: now })
      .where(eq(users.id, userId));
  }

  /** Locale for email rendering; defaults when preferences are missing. */
  async userLocale(userId: string): Promise<Locale> {
    const [row] = await this.db
      .select({ locale: userPreferences.locale })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row?.locale ?? 'en';
  }

  /** Preferences summary for MeSchema (locale, theme, timezone). */
  async findPreferences(
    userId: string,
  ): Promise<{ locale: Locale; theme: 'LIGHT' | 'DARK' | 'SYSTEM'; timezone: string }> {
    const [row] = await this.db
      .select({
        locale: userPreferences.locale,
        theme: userPreferences.theme,
        timezone: userPreferences.timezone,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row ?? { locale: 'en', theme: 'SYSTEM', timezone: 'Asia/Kuala_Lumpur' };
  }

  /** The resend cooldown and daily limit share this count (FR-AUTH-05). */
  async countVerificationTokensSince(userId: string, since: Date): Promise<number> {
    return this.recentVerificationTokens(userId, since);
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
}
