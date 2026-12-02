import { Inject, Injectable } from '@nestjs/common';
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
  constructor(
    private readonly repo: EnforcementAckRepository,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly emitter: RealtimeEmitter,
    private readonly clock: Clock,
  ) {}
  async acknowledge(user: AckPrincipal, ack: z.infer<typeof EnforcementAckSchema>) {
    if (!this.env.FEATURE_BROWSER_ENFORCEMENT || user.clientType !== 'EXTENSION')
      throw new AppException('FEATURE_DISABLED');
    const now = this.clock.now();
    const owned = await this.repo.findBoundBrowser(user, ack.deviceId, now);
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
}
