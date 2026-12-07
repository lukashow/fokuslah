import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { authSessions, devices, users, type Database } from '@fokuslah/db';
import type { AuthClientType } from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import { DB } from '../../infrastructure/database/database.module';

type DeviceTx = Parameters<Parameters<Database['transaction']>[0]>[0];
type Metadata = Pick<
  typeof devices.$inferInsert,
  'installationId' | 'type' | 'platform' | 'name' | 'appVersion' | 'capabilities'
> & { osVersion?: string; fcmToken?: string };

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
      .select({
        id: devices.id,
        name: devices.name,
        platform: sql<'CHROME' | 'FIREFOX'>`${devices.platform}`,
        appVersion: devices.appVersion,
        lastSeenAt: devices.lastSeenAt,
      })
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
        osVersion: input.osVersion ?? null,
        fcmToken: input.fcmToken ?? null,
        capabilities: input.capabilities,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .returning(publicDevice);
    if (!device) throw new AppException('INTERNAL_ERROR');
    return device;
  }

  async listWithPresence(userId: string, onlineDeviceIds: Set<string>) {
    const rows = await this.db
      .select(publicDevice)
      .from(devices)
      .where(and(eq(devices.userId, userId), isNull(devices.revokedAt)))
      .orderBy(asc(devices.type), asc(devices.name), asc(devices.id));
    return rows.map((row) => ({ ...row, online: onlineDeviceIds.has(row.id) }));
  }

  async findOwnedDevice(userId: string, deviceId: string) {
    const [row] = await this.db
      .select({ ...publicDevice, authSessionId: devices.authSessionId })
      .from(devices)
      .where(and(eq(devices.userId, userId), eq(devices.id, deviceId), isNull(devices.revokedAt)));
    return row;
  }

  async update(
    userId: string,
    deviceId: string,
    fields: Partial<Pick<typeof devices.$inferInsert, 'name' | 'fcmToken' | 'appVersion'>>,
    now: Date,
  ) {
    const [device] = await this.db
      .update(devices)
      .set({ ...fields, updatedAt: now })
      .where(and(eq(devices.userId, userId), eq(devices.id, deviceId), isNull(devices.revokedAt)))
      .returning(publicDevice);
    if (!device) throw new AppException('DEVICE_NOT_FOUND');
    return device;
  }

  async revoke(userId: string, deviceId: string, now: Date) {
    const [device] = await this.db
      .update(devices)
      .set({ revokedAt: now, fcmToken: null, updatedAt: now })
      .where(and(eq(devices.userId, userId), eq(devices.id, deviceId), isNull(devices.revokedAt)))
      .returning({ ...publicDevice, authSessionId: devices.authSessionId });
    if (!device) throw new AppException('DEVICE_NOT_FOUND');
    return device;
  }

  async updateLastSeen(userId: string, deviceId: string, now: Date) {
    await this.db
      .update(devices)
      .set({ lastSeenAt: now })
      .where(
        and(
          eq(devices.userId, userId),
          eq(devices.id, deviceId),
          isNull(devices.revokedAt),
          or(isNull(devices.lastSeenAt), lt(devices.lastSeenAt, now)),
        ),
      );
  }

  async fcmTokensForUser(userId: string) {
    return this.db
      .select({ id: devices.id, fcmToken: devices.fcmToken })
      .from(devices)
      .where(
        and(eq(devices.userId, userId), eq(devices.type, 'ANDROID'), isNull(devices.revokedAt)),
      );
  }

  async findByAuthSession(userId: string, authSessionId: string) {
    const [row] = await this.db
      .select({ id: devices.id, userId: devices.userId })
      .from(devices)
      .where(
        and(
          eq(devices.userId, userId),
          eq(devices.authSessionId, authSessionId),
          isNull(devices.revokedAt),
        ),
      );
    return row;
  }

  async setAndroidBlockingCapability(
    userId: string,
    device: Pick<typeof devices.$inferSelect, 'id' | 'capabilities'>,
    supported: boolean,
    now: Date,
    tx: DeviceTx,
  ) {
    const capabilities = device.capabilities.filter((capability) => capability !== 'APP_BLOCKING');
    const [updated] = await tx
      .update(devices)
      .set({
        capabilities: supported ? [...capabilities, 'APP_BLOCKING'] : capabilities,
        updatedAt: now,
      })
      .where(and(eq(devices.userId, userId), eq(devices.id, device.id), isNull(devices.revokedAt)))
      .returning(publicDevice);
    if (!updated) throw new AppException('DEVICE_NOT_FOUND');
    return updated;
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
