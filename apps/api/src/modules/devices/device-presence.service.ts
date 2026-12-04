import { Injectable } from '@nestjs/common';
import { DEVICE_PRESENCE_INTERVAL_SECONDS } from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import type { RealtimeDevicePresenceHandler } from '../../infrastructure/realtime/realtime-device-presence.handler';
import { DevicesRepository } from './devices.repository';

@Injectable()
export class DevicePresenceService implements RealtimeDevicePresenceHandler {
  private readonly sockets = new Map<string, Set<string>>();
  private readonly intervals = new Map<string, ReturnType<typeof setInterval>>();

  constructor(
    private readonly repo: DevicesRepository,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
  ) {}

  async findDeviceByAuthSession(userId: string, authSessionId: string) {
    return this.repo.findByAuthSession(userId, authSessionId);
  }

  async onlineDeviceIds(userId: string): Promise<Set<string>> {
    return this.realtime.deviceSocketIds(userId);
  }

  async deviceConnected(userId: string, deviceId: string, socketId: string): Promise<void> {
    const sockets = this.sockets.get(deviceId) ?? new Set<string>();
    const firstLocalSocket = sockets.size === 0;
    sockets.add(socketId);
    this.sockets.set(deviceId, sockets);
    if (!firstLocalSocket) return;
    this.startHeartbeat(userId, deviceId);
    const soleDeviceSocket = (await this.realtime.deviceSocketCount(deviceId)) === 1;
    const now = this.clock.now();
    await this.repo.updateLastSeen(userId, deviceId, now);
    if (!soleDeviceSocket || this.sockets.get(deviceId) !== sockets || !sockets.size) return;
    this.realtime.toUser(userId, 'device:presence', {
      deviceId,
      online: true,
      lastSeenAt: now.toISOString(),
    });
  }

  async deviceDisconnected(userId: string, deviceId: string, socketId: string): Promise<void> {
    const sockets = this.sockets.get(deviceId);
    if (!sockets?.delete(socketId)) return;
    const lastLocalSocket = sockets.size === 0;
    if (lastLocalSocket) {
      this.sockets.delete(deviceId);
      this.stopHeartbeat(deviceId);
    }
    const now = this.clock.now();
    await this.repo.updateLastSeen(userId, deviceId, now);
    if (
      !lastLocalSocket ||
      (await this.realtime.deviceSocketCount(deviceId)) > 0 ||
      this.sockets.has(deviceId)
    )
      return;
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
      await this.repo.updateLastSeen(userId, deviceId, now);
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
