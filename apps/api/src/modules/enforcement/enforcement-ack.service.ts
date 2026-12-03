import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type Redis from 'ioredis';
import type { EnforcementAckSchema } from '@fokuslah/schemas';
import type { z } from 'zod';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import type {
  AckPrincipal,
  EnforcementAckHandler,
} from '../../infrastructure/realtime/enforcement-ack.handler';
import { NotificationsService } from '../notifications/notifications.service';
import { enforcementLeaseKey } from './enforcement-versions';
import { EnforcementAckRepository } from './enforcement-ack.repository';

// Serialize competing HTTP/socket acknowledgments. Never retain arbitrary client error text.
const saveNewest = `
if redis.call('HGET',KEYS[2],'version') ~= ARGV[1] then return 0 end
local ttl = tonumber(redis.call('HGET',KEYS[2],'validUntilMs') or '0') - tonumber(ARGV[4])
if ttl <= 0 then return 0 end
local old = tonumber(redis.call('HGET', KEYS[1], 'version') or '-1')
if old > tonumber(ARGV[1]) or (old == tonumber(ARGV[1]) and redis.call('HGET', KEYS[1], 'applied') == ARGV[2]) then return 0 end
redis.call('HSET', KEYS[1], 'version', ARGV[1], 'applied', ARGV[2], 'at', ARGV[3])
redis.call('PEXPIRE', KEYS[1], ttl)
return 1`;

@Injectable()
export class EnforcementAckService implements EnforcementAckHandler {
  private readonly logger = new Logger(EnforcementAckService.name);

  constructor(
    private readonly repo: EnforcementAckRepository,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly emitter: RealtimeEmitter,
    private readonly clock: Clock,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  async acknowledge(user: AckPrincipal, ack: z.infer<typeof EnforcementAckSchema>) {
    const isBrowser = user.clientType === 'EXTENSION' && this.env.FEATURE_BROWSER_ENFORCEMENT;
    const isAndroid = user.clientType === 'ANDROID' && this.env.FEATURE_ENFORCEMENT;
    if (!isBrowser && !isAndroid) throw new AppException('FEATURE_DISABLED');
    const now = this.clock.now();
    const owned = isAndroid
      ? await this.repo.findBoundAndroid(user, ack.deviceId, now)
      : await this.repo.findBoundBrowser(user, ack.deviceId, now);
    if (!owned) throw new AppException('DEVICE_NOT_FOUND');
    if (ack.version < 1) return;
    const at = now.toISOString();
    const changed = await this.redis.eval(
      saveNewest,
      2,
      `fokuslah:enforcement:ack:${user.id}:${owned.id}`,
      enforcementLeaseKey(user.id),
      ack.version,
      String(ack.applied),
      at,
      now.getTime(),
    );
    if (changed === 1)
      this.emitter.toEnforcementHost(user.id, {
        deviceId: owned.id,
        version: ack.version,
        applied: ack.applied,
        at,
      });
  }

  /**
   * BR-ENF-10 / AC-ENF-10: After ENFORCEMENT_ACK_TIMEOUT_SECONDS (10 s), any registered
   * Android device that has not acknowledged the active lockdown produces a LOCKDOWN_FAILED
   * notification and emits an unacknowledged enforcement:device-status warning to the host.
   */
  async handleAckTimeout(userId: string, sessionId: string, expectedVersion: number) {
    if (!this.env.FEATURE_ENFORCEMENT) return;
    const now = this.clock.now();
    const lease = await this.redis.hgetall(enforcementLeaseKey(userId));
    if (!lease.version || Number(lease.version) !== expectedVersion) return;
    if (!lease.validUntilMs || Number(lease.validUntilMs) <= now.getTime()) return;

    const androidDevices = await this.repo.activeAndroidDevices(userId);
    if (androidDevices.length === 0) return;

    const notifications = this.moduleRef?.get(NotificationsService, { strict: false });
    const at = now.toISOString();

    for (const device of androidDevices) {
      const ack = await this.redis.hgetall(`fokuslah:enforcement:ack:${userId}:${device.id}`);
      const acked = Number(ack.version ?? 0) >= expectedVersion && ack.applied === 'true';
      if (acked) continue;

      this.emitter.toEnforcementHost(userId, {
        deviceId: device.id,
        version: expectedVersion,
        applied: false,
        at,
      });

      try {
        await notifications?.notify({
          userId,
          type: 'LOCKDOWN_FAILED',
          params: { sessionId, deviceId: device.id, deviceName: device.name },
        });
      } catch {
        this.logger.warn('Failed to emit LOCKDOWN_FAILED notification');
      }
    }
  }
}
