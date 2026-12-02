import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm';
import { authSessions, devices, users, type Database } from '@fokuslah/db';
import type { AuthClientType } from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import { DB } from '../../infrastructure/database/database.module';

type DeviceTx = Parameters<Parameters<Database['transaction']>[0]>[0];
type Metadata = Pick<
  typeof devices.$inferInsert,
  'installationId' | 'type' | 'platform' | 'name' | 'appVersion' | 'capabilities'
>;

// Only these fields cross the registration boundary. In particular, a Device
// response is not a credential and says nothing about socket presence.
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

@Injectable()
export class DevicesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  browserInstallations(userId: string) {
    return this.db
      .select({ id: devices.id, name: devices.name, platform: devices.platform })
      .from(devices)
      .where(
        and(
          eq(devices.userId, userId),
          eq(devices.type, 'BROWSER_EXTENSION'),
          inArray(devices.platform, ['CHROME', 'FIREFOX']),
          isNull(devices.revokedAt),
        ),
      )
      .orderBy(asc(devices.platform), asc(devices.name), asc(devices.id));
  }

  // Serialize the check-and-create on a row that exists even for the first
  // installation. M8-02's Android writer must use this same owner lock.
  withOwner<T>(userId: string, work: (tx: DeviceTx) => Promise<T>) {
    return this.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ status: users.status })
        .from(users)
        .where(eq(users.id, userId))
        .for('no key update');
      if (!owner) throw new AppException('UNAUTHENTICATED');
      if (owner.status === 'PENDING_DELETION') throw new AppException('ACCOUNT_PENDING_DELETION');
      if (owner.status === 'PENDING_VERIFICATION')
        throw new AppException('AUTH_EMAIL_NOT_VERIFIED');
      return work(tx);
    });
  }

  async authSession(userId: string, sessionId: string, clientType: AuthClientType, tx: DeviceTx) {
    const [session] = await tx
      .select({ revokedAt: authSessions.revokedAt, expiresAt: authSessions.expiresAt })
      .from(authSessions)
      .where(
        and(
          eq(authSessions.userId, userId),
          eq(authSessions.id, sessionId),
          eq(authSessions.clientType, clientType),
        ),
      )
      .for('share');
    return session;
  }

  async installation(userId: string, installationId: string, tx: DeviceTx) {
    const [row] = await tx
      .select({ device: publicDevice, authSessionId: devices.authSessionId })
      .from(devices)
      .where(and(eq(devices.userId, userId), eq(devices.installationId, installationId)));
    return row;
  }

  async activeCount(userId: string, tx: DeviceTx) {
    const [row] = await tx
      .select({ value: count() })
      .from(devices)
      .where(and(eq(devices.userId, userId), isNull(devices.revokedAt)));
    if (!row) throw new AppException('INTERNAL_ERROR');
    return row.value;
  }

  async insert(userId: string, sessionId: string, input: Metadata, now: Date, tx: DeviceTx) {
    const [device] = await tx
      .insert(devices)
      .values({
        userId,
        authSessionId: sessionId,
        installationId: input.installationId,
        type: input.type,
        platform: input.platform,
        name: input.name,
        appVersion: input.appVersion,
        capabilities: input.capabilities,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .returning(publicDevice);
    if (!device) throw new AppException('INTERNAL_ERROR');
    return device;
  }

  async bind(
    userId: string,
    identity: Pick<typeof devices.$inferSelect, 'id' | 'type'>,
    oldSessionId: string | null,
    sessionId: string,
    now: Date,
    tx: DeviceTx,
  ) {
    const [device] = await tx
      .update(devices)
      .set({ authSessionId: sessionId, updatedAt: now })
      .where(
        and(
          eq(devices.userId, userId),
          eq(devices.id, identity.id),
          eq(devices.type, identity.type),
          isNull(devices.revokedAt),
          oldSessionId === null
            ? isNull(devices.authSessionId)
            : eq(devices.authSessionId, oldSessionId),
        ),
      )
      .returning(publicDevice);
    if (!device) throw new AppException('DEVICE_NOT_FOUND');
    return device;
  }
}
