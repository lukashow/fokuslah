import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { authSessions, companionOffers, devices, focusSessions, type Database } from '@fokuslah/db';
import type { CompanionOfferCloseReason } from '@fokuslah/shared';
import { DB } from '../../infrastructure/database/database.module';

export type CompanionOfferRow = typeof companionOffers.$inferSelect;
type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

export interface CompanionSessionRow {
  id: string;
  userId: string;
  focusSessionId: string | null;
  deviceId: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface CompanionSessionState extends CompanionSessionRow {
  /** FR-DEV-07: the accepting device still exists and is not revoked. */
  deviceActive: boolean;
}

const companionSession = {
  id: authSessions.id,
  userId: authSessions.userId,
  focusSessionId: authSessions.focusSessionId,
  deviceId: authSessions.deviceId,
  expiresAt: authSessions.expiresAt,
  revokedAt: authSessions.revokedAt,
};

/** Companion Offers and camera companion auth sessions (BR-PAIR-03, BR-PAIR-06). */
@Injectable()
export class CompanionRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** The owner's ACTIVE focus session and its host socket, or undefined (404 for others). */
  async activeSession(
    userId: string,
    sessionId: string,
  ): Promise<{ id: string; hostConnectionId: string | null } | undefined> {
    const [row] = await this.db
      .select({ id: focusSessions.id, hostConnectionId: focusSessions.hostConnectionId })
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.id, sessionId),
          eq(focusSessions.userId, userId),
          eq(focusSessions.status, 'ACTIVE'),
        ),
      )
      .limit(1);
    return row;
  }

  /**
   * Creates an offer and closes the user's open one with SUPERSEDED. A per-user advisory
   * lock serializes concurrent creates so the one-open-offer index never fails.
   */
  async createOffer(
    userId: string,
    focusSessionId: string | null,
    now: Date,
    expiresAt: Date,
  ): Promise<{ offer: CompanionOfferRow; superseded: CompanionOfferRow[] }> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'companion-offer:' + userId}))`);
      const superseded = await this.close(tx, userId, 'SUPERSEDED', now);
      const [offer] = await tx
        .insert(companionOffers)
        .values({ userId, focusSessionId, expiresAt, createdAt: now, updatedAt: now })
        .returning();
      if (!offer) throw new Error('Companion offer insert returned no row');
      return { offer, superseded };
    });
  }

  private close(tx: Tx, userId: string, reason: CompanionOfferCloseReason, now: Date) {
    return tx
      .update(companionOffers)
      .set({ closedReason: reason, updatedAt: now })
      .where(and(eq(companionOffers.userId, userId), isNull(companionOffers.closedReason)))
      .returning();
  }

  async findOffer(userId: string, id: string): Promise<CompanionOfferRow | undefined> {
    const [row] = await this.db
      .select()
      .from(companionOffers)
      .where(and(eq(companionOffers.id, id), eq(companionOffers.userId, userId)))
      .limit(1);
    return row;
  }

  /** Closes one open offer with CANCELLED; returns undefined when it was already closed. */
  async cancelOffer(userId: string, id: string, now: Date): Promise<CompanionOfferRow | undefined> {
    const [row] = await this.db
      .update(companionOffers)
      .set({ closedReason: 'CANCELLED', updatedAt: now })
      .where(
        and(
          eq(companionOffers.id, id),
          eq(companionOffers.userId, userId),
          isNull(companionOffers.closedReason),
        ),
      )
      .returning();
    return row;
  }

  /** FR-DEV-10: first accept wins; `undefined` when the offer is closed or expired. */
  async acceptOffer(
    userId: string,
    id: string,
    deviceId: string,
    now: Date,
  ): Promise<CompanionOfferRow | undefined> {
    const [row] = await this.db
      .update(companionOffers)
      .set({
        closedReason: 'ACCEPTED',
        acceptedByDeviceId: deviceId,
        acceptedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(companionOffers.id, id),
          eq(companionOffers.userId, userId),
          isNull(companionOffers.closedReason),
          gt(companionOffers.expiresAt, now),
        ),
      )
      .returning();
    return row;
  }

  /**
   * `companion-offer-expiry`, and FR-DEV-09's "earlier when it is read" for one user:
   * closes open offers past `expiresAt` with EXPIRED.
   */
  async expireOffers(now: Date, userId?: string): Promise<CompanionOfferRow[]> {
    return this.db
      .update(companionOffers)
      .set({ closedReason: 'EXPIRED', updatedAt: now })
      .where(
        and(
          isNull(companionOffers.closedReason),
          lte(companionOffers.expiresAt, now),
          userId ? eq(companionOffers.userId, userId) : undefined,
        ),
      )
      .returning();
  }

  /** The caller's own registered Android device, identified by its auth session. */
  async androidDevice(userId: string, authSessionId: string): Promise<{ id: string } | undefined> {
    const [row] = await this.db
      .select({ id: devices.id })
      .from(devices)
      .where(
        and(
          eq(devices.userId, userId),
          eq(devices.authSessionId, authSessionId),
          eq(devices.type, 'ANDROID'),
          isNull(devices.revokedAt),
        ),
      )
      .limit(1);
    return row;
  }

  /** Creates the companion's auth session; it has no refresh token (an unusable hash). */
  async createCompanionSession(data: {
    userId: string;
    deviceId: string;
    focusSessionId: string | null;
    expiresAt: Date;
    unusableRefreshHash: string;
    familyId: string;
    now: Date;
  }): Promise<CompanionSessionRow> {
    const [row] = await this.db
      .insert(authSessions)
      .values({
        userId: data.userId,
        clientType: 'CAMERA_COMPANION',
        focusSessionId: data.focusSessionId,
        deviceId: data.deviceId,
        familyId: data.familyId,
        refreshTokenHash: data.unusableRefreshHash,
        expiresAt: data.expiresAt,
        lastUsedAt: data.now,
        createdAt: data.now,
        updatedAt: data.now,
      })
      .returning(companionSession);
    if (!row) throw new Error('Companion session insert returned no row');
    return row;
  }

  async companionSession(id: string): Promise<CompanionSessionState | undefined> {
    const [row] = await this.db
      .select({
        ...companionSession,
        deviceActive: sql<boolean>`(${devices.id} IS NOT NULL AND ${devices.revokedAt} IS NULL)`,
      })
      .from(authSessions)
      .leftJoin(devices, eq(devices.id, authSessions.deviceId))
      .where(and(eq(authSessions.id, id), eq(authSessions.clientType, 'CAMERA_COMPANION')))
      .limit(1);
    return row;
  }

  /** Unrevoked companions bound to one session of the user. */
  async boundCompanions(userId: string, sessionId: string, now: Date): Promise<string[]> {
    const rows = await this.db
      .select({ id: authSessions.id })
      .from(authSessions)
      .where(
        and(
          eq(authSessions.userId, userId),
          eq(authSessions.clientType, 'CAMERA_COMPANION'),
          eq(authSessions.focusSessionId, sessionId),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, now),
        ),
      );
    return rows.map((row) => row.id);
  }

  /** BR-PAIR-03: unbound, still-valid companions of the user bind to the session now hosted. */
  async bindUnbound(
    userId: string,
    sessionId: string,
    expiresAt: Date,
    now: Date,
  ): Promise<CompanionSessionRow[]> {
    return this.db
      .update(authSessions)
      .set({ focusSessionId: sessionId, expiresAt, updatedAt: now })
      .where(
        and(
          eq(authSessions.userId, userId),
          eq(authSessions.clientType, 'CAMERA_COMPANION'),
          isNull(authSessions.focusSessionId),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, now),
        ),
      )
      .returning(companionSession);
  }

  /** Companion sessions whose window lapsed or whose bound session is no longer ACTIVE. */
  async revokeStaleCompanions(now: Date): Promise<string[]> {
    const ended = this.db
      .select({ id: focusSessions.id })
      .from(focusSessions)
      .where(ne(focusSessions.status, 'ACTIVE'));
    const rows = await this.db
      .update(authSessions)
      .set({ revokedAt: now, revokedReason: 'COMPANION_ENDED', updatedAt: now })
      .where(
        and(
          eq(authSessions.clientType, 'CAMERA_COMPANION'),
          isNull(authSessions.revokedAt),
          or(
            lte(authSessions.expiresAt, now),
            and(
              isNotNull(authSessions.focusSessionId),
              inArray(authSessions.focusSessionId, ended),
            ),
          ),
        ),
      )
      .returning({ id: authSessions.id });
    return rows.map((row) => row.id);
  }

  async revokeCompanion(id: string, now: Date): Promise<void> {
    await this.db
      .update(authSessions)
      .set({ revokedAt: now, revokedReason: 'COMPANION_ENDED', updatedAt: now })
      .where(and(eq(authSessions.id, id), isNull(authSessions.revokedAt)));
  }
}
