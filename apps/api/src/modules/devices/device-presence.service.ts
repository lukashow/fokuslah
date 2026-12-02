import { Injectable } from '@nestjs/common';
import { DEVICE_PRESENCE_INTERVAL_SECONDS } from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import type { RealtimeDevicePresenceHandler } from '../../infrastructure/realtime/realtime-device-presence.handler';
import { DevicesRepository } from './devices.repository';

@Injectable()
export class DevicePresenceService implements RealtimeDevicePresenceHandler {
  private readonly intervals = new Map<string, ReturnType<typeof setInterval>>();

  constructor(
    private readonly repo: DevicesRepository,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
  ) {}

  async findDeviceByAuthSession(authSessionId: string) {
    return this.repo.findByAuthSession(authSessionId);
  }

  async onlineDeviceIds(userId: string): Promise<Set<string>> {
    return this.realtime.deviceSocketIds(userId);
  }

  async deviceConnected(userId: string, deviceId: string): Promise<void> {
    const now = this.clock.now();
    await this.repo.updateLastSeen(deviceId, now);
    this.realtime.toUser(userId, 'device:presence', {
      deviceId,
      online: true,
      lastSeenAt: now.toISOString(),
    });
    this.startHeartbeat(userId, deviceId);
  }

  async deviceDisconnected(userId: string, deviceId: string): Promise<void> {
    this.stopHeartbeat(deviceId);
    const now = this.clock.now();
    await this.repo.updateLastSeen(deviceId, now);
    this.realtime.toUser(userId, 'device:presence', {
      deviceId,
      online: false,
      lastSeenAt: now.toISOString(),
    });
  }

  private startHeartbeat(userId: string, deviceId: string): void {
    this.stopHeartbeat(deviceId);
    const interval = setInterval(async () => {
      const now = this.clock.now();
      await this.repo.updateLastSeen(deviceId, now);
    }, DEVICE_PRESENCE_INTERVAL_SECONDS * 1000);
    this.intervals.set(deviceId, interval);
  }

  private stopHeartbeat(deviceId: string): void {
    const interval = this.intervals.get(deviceId);
    if (interval) {
      clearInterval(interval);
      this.intervals.delete(deviceId);
    }
  }
}
