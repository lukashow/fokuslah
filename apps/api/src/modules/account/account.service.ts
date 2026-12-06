import { Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { compare } from 'bcrypt';
import type { z } from 'zod';
import { DataExportSchema, type Me, type RequestDeletionInput } from '@fokuslah/schemas';
import { DATA_EXPORT_DAILY_MAX, DATA_EXPORT_TTL_DAYS } from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { Clock } from '../../common/clock/clock';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { FocusSessionsService } from '../focus-sessions/focus-sessions.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';
import { localDateIn } from '../users/users.rules';
import { FirebaseBroker } from '../auth/firebase-broker';
import { AccountRepository } from './account.repository';

type DataExportInput = z.input<typeof DataExportSchema>;

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly repository: AccountRepository,
    private readonly storage: StorageService,
    private readonly users: UsersService,
    private readonly sessions: FocusSessionsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeEmitter,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly clock: Clock,
    private readonly firebase: FirebaseBroker,
  ) {}

  /** UL-04: password re-entry, end focus, revoke other sessions and devices, email. */
  async requestDeletion(
    userId: string,
    authSessionId: string,
    input: RequestDeletionInput,
  ): Promise<Me> {
    const user = await this.repository.findUser(userId);
    if (!user) throw new AppException('AUTH_INVALID_CREDENTIALS');
    if (user.status === 'PENDING_DELETION') return this.users.me(userId);
    if (!user.passwordHash || !(await compare(input.password, user.passwordHash)))
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    return this.scheduleDeletion(userId, authSessionId);
  }

  async requestFirebaseDeletion(userId: string, authSessionId: string, proof: string): Promise<Me> {
    const now = this.clock.now();
    if (
      !(await this.repository.markFirebaseDeletionPending(userId, authSessionId, now, () =>
        this.firebase.consumeDeletionProof(proof, userId, authSessionId),
      ))
    )
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    return this.finishSchedulingDeletion(userId, authSessionId, now);
  }

  private async scheduleDeletion(userId: string, authSessionId: string): Promise<Me> {
    const now = this.clock.now();
    await this.repository.setStatus(userId, 'PENDING_DELETION', now);
    return this.finishSchedulingDeletion(userId, authSessionId, now);
  }

  private async finishSchedulingDeletion(
    userId: string,
    authSessionId: string,
    now: Date,
  ): Promise<Me> {
    await this.redis.del(`fokuslah:status:${userId}`);
    const active = await this.sessions.active(userId);
    if (active) {
      await this.sessions.endForDeletion(userId, active.id);
    }
    const revoked = await this.repository.revokeOtherSessions(
      userId,
      authSessionId,
      'ACCOUNT_DELETED',
      now,
    );
    for (const sessionId of revoked) this.realtime.disconnectSession(sessionId);
    await this.repository.revokeDevices(userId, now);
    await this.repository.insertAudit(userId, 'ACCOUNT_DELETION_REQUESTED', userId);
    await this.notifications.notify({ userId, type: 'ACCOUNT_DELETION_SCHEDULED' });
    return this.users.me(userId);
  }

  /** UL-05: restore ACTIVE and confirm by email. */
  async cancelDeletion(userId: string): Promise<Me> {
    const user = await this.repository.findUser(userId);
    if (!user || user.status !== 'PENDING_DELETION')
      throw new AppException('ACCOUNT_NOT_PENDING_DELETION');
    if (!(await this.repository.cancelDeletionWithinGrace(userId, this.clock.now())))
      throw new AppException('ACCOUNT_NOT_PENDING_DELETION');
    await this.redis.del(`fokuslah:status:${userId}`);
    await this.repository.insertAudit(userId, 'ACCOUNT_DELETION_CANCELLED', userId);
    await this.notifications.notify({ userId, type: 'ACCOUNT_DELETION_CANCELLED' });
    return this.users.me(userId);
  }

  async listExports(userId: string): Promise<DataExportInput[]> {
    return (await this.repository.listExports(userId)).map((row) => this.toExport(row));
  }

  /** BR-DATA-04: one export per local day; the encrypted file is ready immediately. */
  async createExport(userId: string): Promise<DataExportInput> {
    const timezone = (await this.repository.timezone(userId)) ?? 'UTC';
    const today = localDateIn(timezone, this.clock.now());
    const existing = await this.repository.listExports(userId);
    const todayCount = existing.filter(
      (row) => localDateIn(timezone, row.createdAt) === today,
    ).length;
    if (todayCount >= DATA_EXPORT_DAILY_MAX) throw new AppException('EXPORT_LIMIT_REACHED');
    // Serialize the read-then-write limit per user/local day.
    const lockKey = `fokuslah:export:${userId}:${today}`;
    if (!(await this.redis.set(lockKey, '1', 'EX', 86_400, 'NX')))
      throw new AppException('EXPORT_LIMIT_REACHED');
    let objectId: string | undefined;
    try {
      const record = await this.repository.createExport(userId);
      const data = await this.repository.exportData(userId);
      const avatarId = await this.repository.exportAvatarId(userId);
      if (avatarId) {
        try {
          const avatar = await this.storage.get(avatarId, userId);
          if (avatar.meta.purpose === 'PROFILE_AVATAR') {
            data.profileAvatar = {
              contentType: 'image/png',
              base64: avatar.data.toString('base64'),
            };
          }
        } catch (error) {
          if (!(error instanceof AppException) || error.code !== 'NOT_FOUND') throw error;
        }
      }
      const buffer = Buffer.from(
        JSON.stringify({ exportedAt: this.clock.now(), ...data }, null, 2),
      );
      const object = await this.storage.put(userId, 'DATA_EXPORT', 'application/json', buffer);
      objectId = object.id;
      const expiresAt = new Date(this.clock.now().getTime() + DATA_EXPORT_TTL_DAYS * 86_400_000);
      const ready = await this.repository.markExportReady(record.id, object.id, expiresAt);
      if (!ready) throw new Error('Data export could not be marked ready');
      await this.notifications.notify({
        userId,
        type: 'DATA_EXPORT_READY',
        params: { exportId: ready.id },
      });
      return this.toExport(ready);
    } catch (error) {
      await this.redis.del(lockKey);
      if (objectId) await this.storage.delete(objectId, userId).catch(() => {});
      this.logger.error(`Data export failed: ${String(error)}`);
      throw error;
    }
  }

  async downloadExport(
    userId: string,
    exportId: string,
  ): Promise<{ data: Buffer; filename: string }> {
    const row = await this.repository.findExport(userId, exportId);
    if (!row) throw new AppException('EXPORT_NOT_FOUND');
    const now = this.clock.now();
    if (row.status !== 'READY' || !row.storedObjectId || !row.expiresAt || row.expiresAt <= now) {
      if (row.status === 'READY') await this.repository.expireExport(row.id);
      throw new AppException('EXPORT_EXPIRED');
    }
    const { data } = await this.storage.get(row.storedObjectId, userId);
    const timezone = (await this.repository.timezone(userId)) ?? 'UTC';
    return {
      data,
      filename: `fokuslah-export-${localDateIn(timezone, now)}.json`,
    };
  }

  private toExport(row: {
    id: string;
    status: DataExportInput['status'];
    createdAt: Date;
    expiresAt: Date | null;
  }): DataExportInput {
    return {
      id: row.id,
      status: row.status,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
    } as unknown as DataExportInput;
  }
}
