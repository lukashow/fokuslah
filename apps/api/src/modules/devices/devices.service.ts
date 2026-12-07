import { Inject, Injectable } from '@nestjs/common';
import type { RegisterDeviceInput, UpdateDeviceInput } from '@fokuslah/schemas';
import { DEVICE_ACTIVE_MAX } from '@fokuslah/shared';
import type { CurrentUser } from '../../common/auth/current-user.decorator';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { DevicesRepository } from './devices.repository';
import { DevicePresenceService } from './device-presence.service';

type Principal = Pick<CurrentUser, 'id' | 'authSessionId' | 'clientType'>;
type Session = { revokedAt: Date | null; expiresAt: Date };
const isLive = (session: Session, now: Date) =>
  session.revokedAt === null && session.expiresAt > now;

@Injectable()
export class DevicesService {
  constructor(
    private readonly repo: DevicesRepository,
    private readonly clock: Clock,
    private readonly realtime: RealtimeEmitter,
    private readonly presence: DevicePresenceService,
    @Inject(API_ENV) private readonly env: Pick<ApiEnv, 'FEATURE_BROWSER_ENFORCEMENT'>,
  ) {}

  async browserInstallations(owner: string) {
    const onlineIds = await this.presence.onlineDeviceIds(owner);
    const rows = await this.repo.browserInstallations(owner);
    return rows.map((row) => ({ ...row, online: onlineIds.has(row.id) }));
  }

  register(user: Principal, input: RegisterDeviceInput, androidBlocking?: boolean) {
    const isAndroid = input.type === 'ANDROID';
    if (!isAndroid && !this.env.FEATURE_BROWSER_ENFORCEMENT)
      throw new AppException('FEATURE_DISABLED');
    if (!isAndroid && user.clientType !== 'EXTENSION') throw new AppException('FORBIDDEN');
    if (isAndroid && user.clientType !== 'ANDROID') throw new AppException('FORBIDDEN');
    const { id: userId, authSessionId, clientType } = user;
    return this.repo.withOwner(userId, async (tx) => {
      const session = await this.repo.authSession(userId, authSessionId, clientType, tx);
      const now = this.clock.now();
      if (!session || !isLive(session, now)) throw new AppException('UNAUTHENTICATED');
      const row = await this.repo.installation(userId, input.installationId, tx);
      if (row) {
        if (row.device.revokedAt !== null) throw new AppException('DEVICE_NOT_FOUND');
        if (row.device.type !== input.type || row.device.platform !== input.platform)
          throw new AppException('CONFLICT');
        const updateCapability = async (device: typeof row.device) => {
          if (
            !isAndroid ||
            androidBlocking === undefined ||
            device.capabilities.includes('APP_BLOCKING') === androidBlocking
          )
            return device;
          return this.repo.setAndroidBlockingCapability(userId, device, androidBlocking, now, tx);
        };
        if (row.authSessionId === authSessionId) return updateCapability(row.device);
        if (row.authSessionId !== null) {
          const old = await this.repo.authSession(userId, row.authSessionId, clientType, tx);
          if (!isAndroid) {
            if (!old || isLive(old, now)) throw new AppException('CONFLICT');
          } else if (old && isLive(old, now)) {
            // Android: allow rebind even when old session is live (re-login on same device)
            this.realtime.disconnectSession(row.authSessionId);
          }
        }
        const device = await this.repo.bind(
          userId,
          row.device,
          row.authSessionId,
          authSessionId,
          now,
          tx,
        );
        return updateCapability(device);
      }
      if ((await this.repo.activeCount(userId, tx)) >= DEVICE_ACTIVE_MAX)
        throw new AppException('DEVICE_LIMIT');
      const capabilities = isAndroid
        ? androidBlocking
          ? (['APP_BLOCKING'] as const)
          : []
        : (['WEB_BLOCKING'] as const);
      const metadata = { ...input, capabilities: [...capabilities] };
      return this.repo.insert(userId, authSessionId, metadata, now, tx);
    });
  }

  async list(userId: string, onlineDeviceIds: Set<string>) {
    return this.repo.listWithPresence(userId, onlineDeviceIds);
  }

  async update(userId: string, deviceId: string, input: UpdateDeviceInput) {
    const now = this.clock.now();
    return this.repo.update(userId, deviceId, input, now);
  }

  async remove(userId: string, deviceId: string) {
    const now = this.clock.now();
    const device = await this.repo.revoke(userId, deviceId, now);
    if (device.authSessionId) {
      this.realtime.disconnectSession(device.authSessionId);
    }
    this.realtime.toUser(userId, 'device:presence', {
      deviceId: device.id,
      online: false,
      lastSeenAt: now.toISOString(),
    });
    return device;
  }
}
