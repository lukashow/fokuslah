import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNull } from 'drizzle-orm';
import {
  authSessions,
  devices,
  focusSessions,
  pairingCodes,
  users,
  type Database,
} from '@fokuslah/db';
import { PAIRING_CODE_MAX_OPEN } from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import { DB } from '../../infrastructure/database/database.module';

export type PairingTx = Parameters<Parameters<Database['transaction']>[0]>[0];

const publicDevice = {
  id: devices.id,
  type: devices.type,
  platform: devices.platform,
  name: devices.name,
  appVersion: devices.appVersion,
  capabilities: devices.capabilities,
  lastSeenAt: devices.lastSeenAt,
  revokedAt: devices.revokedAt,
  createdAt: devices.createdAt,
  updatedAt: devices.updatedAt,
};

export type PublicDeviceRow = {
  id: string;
  type: (typeof devices.$inferSelect)['type'];
  platform: (typeof devices.$inferSelect)['platform'];
  name: string;
  appVersion: string;
  capabilities: (typeof devices.$inferSelect)['capabilities'];
  lastSeenAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ClaimCodeResult =
  | { kind: 'invalid' }
  | { kind: 'mismatch' }
  | { kind: 'no_device' }
  | { kind: 'claimed'; device: PublicDeviceRow; focusSessionId: string | null };

@Injectable()
export class PairingCodesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  withOwner<T>(userId: string, work: (tx: PairingTx) => Promise<T>) {
    return this.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('no key update');
      if (!owner) throw new AppException('NOT_FOUND');
      return work(tx);
    });
  }

  async activeSession(tx: PairingTx, userId: string, sessionId: string) {
    const [row] = await tx
      .select({ id: focusSessions.id })
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.id, sessionId),
          eq(focusSessions.userId, userId),
          eq(focusSessions.status, 'ACTIVE'),
        ),
      );
    return row ?? null;
  }

  /**
   * BR-PAIR-01 / AC-DEV-05: Max 5 unconsumed codes per user; creating a 6th invalidates the oldest.
   * Caller holds the owner lock via `withOwner`.
   */
  async createLockdownCode(
    tx: PairingTx,
    input: {
      userId: string;
      codeHash: string;
      focusSessionId: string;
      expiresAt: Date;
      now: Date;
    },
  ) {
    const openCodes = await tx
      .select({ id: pairingCodes.id })
      .from(pairingCodes)
      .where(
        and(
          eq(pairingCodes.userId, input.userId),
          isNull(pairingCodes.consumedAt),
          gt(pairingCodes.expiresAt, input.now),
        ),
      )
      .orderBy(asc(pairingCodes.createdAt), asc(pairingCodes.id));

    const excessCount = openCodes.length - (PAIRING_CODE_MAX_OPEN - 1);
    if (excessCount > 0) {
      const toInvalidate = openCodes.slice(0, excessCount).map((row) => row.id);
      await tx
        .update(pairingCodes)
        .set({ consumedAt: input.now, updatedAt: input.now })
        .where(inArray(pairingCodes.id, toInvalidate));
    }

    const [created] = await tx
      .insert(pairingCodes)
      .values({
        userId: input.userId,
        purpose: 'ANDROID_LOCKDOWN',
        codeHash: input.codeHash,
        focusSessionId: input.focusSessionId,
        expiresAt: input.expiresAt,
        createdAt: input.now,
        updatedAt: input.now,
      })
      .returning({
        id: pairingCodes.id,
        expiresAt: pairingCodes.expiresAt,
        focusSessionId: pairingCodes.focusSessionId,
      });
    if (!created) throw new AppException('INTERNAL_ERROR');
    return created;
  }

  /**
   * FR-DEV-02 / BR-PAIR-02 / BR-PAIR-05 / AC-DEV-01..03:
   * Atomically consumes an unexpired, unconsumed ANDROID_LOCKDOWN code belonging to the claimant.
   */
  async claimLockdownCode(
    codeHash: string,
    claimantUserId: string,
    claimantAuthSessionId: string,
    now: Date,
  ): Promise<ClaimCodeResult> {
    const [existing] = await this.db
      .select({
        id: pairingCodes.id,
        userId: pairingCodes.userId,
        purpose: pairingCodes.purpose,
        focusSessionId: pairingCodes.focusSessionId,
      })
      .from(pairingCodes)
      .where(
        and(
          eq(pairingCodes.codeHash, codeHash),
          isNull(pairingCodes.consumedAt),
          gt(pairingCodes.expiresAt, now),
        ),
      );

    if (!existing || existing.purpose !== 'ANDROID_LOCKDOWN') {
      return { kind: 'invalid' };
    }
    if (existing.userId !== claimantUserId) {
      return { kind: 'mismatch' };
    }

    const [device] = await this.db
      .select(publicDevice)
      .from(devices)
      .innerJoin(
        authSessions,
        and(eq(authSessions.id, devices.authSessionId), eq(authSessions.userId, claimantUserId)),
      )
      .where(
        and(
          eq(devices.userId, claimantUserId),
          eq(devices.authSessionId, claimantAuthSessionId),
          eq(devices.type, 'ANDROID'),
          isNull(devices.revokedAt),
          isNull(authSessions.revokedAt),
          eq(authSessions.clientType, 'ANDROID'),
          gt(authSessions.expiresAt, now),
        ),
      );
    if (!device) {
      return { kind: 'no_device' };
    }

    const [consumed] = await this.db
      .update(pairingCodes)
      .set({
        consumedAt: now,
        consumedByDeviceId: device.id,
        updatedAt: now,
      })
      .where(
        and(
          eq(pairingCodes.id, existing.id),
          eq(pairingCodes.userId, claimantUserId),
          isNull(pairingCodes.consumedAt),
          gt(pairingCodes.expiresAt, now),
        ),
      )
      .returning({ focusSessionId: pairingCodes.focusSessionId });

    if (!consumed) {
      return { kind: 'invalid' };
    }

    return { kind: 'claimed', device, focusSessionId: consumed.focusSessionId };
  }
}
