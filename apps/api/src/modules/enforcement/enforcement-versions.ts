import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../../infrastructure/redis/redis.module';

export interface IssuedLease {
  version: number;
  signature: string;
  computedAt: string;
  validUntil: string;
  due: number;
}
const DUE = 'enforcement:refresh:due';
const key = (owner: string) => `enforcement:lease:${owner}`;
export { key as enforcementLeaseKey };
// The snapshot was computed against this exact previous version. Never let a
// slow read publish an older DB view with a newer version. Record recovery work
// in the same atomic operation so a crash cannot lose an expiring unlock.
const commit = `
if tonumber(redis.call('HGET',KEYS[1],'version') or '0') ~= tonumber(ARGV[1]) then return 0 end
redis.call('HSET',KEYS[1],'version',ARGV[2],'signature',ARGV[3],'computedAt',ARGV[4],'validUntil',ARGV[5],'due',ARGV[6],'validUntilMs',ARGV[8])
if tonumber(ARGV[6]) > 0 then
  redis.call('ZADD',KEYS[2],ARGV[6],ARGV[7])
  redis.call('PERSIST',KEYS[1])
else
  redis.call('ZREM',KEYS[2],ARGV[7])
  redis.call('PEXPIRE',KEYS[1],ARGV[9])
end
return 1`;
@Injectable()
export class EnforcementVersions {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  async current(userId: string) {
    return Number(await this.redis.hget(key(userId), 'version'));
  }
  async read(userId: string): Promise<IssuedLease | null> {
    const [version, signature, computedAt, validUntil, due] = await this.redis.hmget(
      key(userId),
      'version',
      'signature',
      'computedAt',
      'validUntil',
      'due',
    );
    return version && signature && computedAt && validUntil
      ? { version: Number(version), signature, computedAt, validUntil, due: Number(due) }
      : null;
  }
  async issue(userId: string, expected: number, lease: IssuedLease) {
    const until = Date.parse(lease.validUntil);
    // The time floor used for the next issuance must also exceed this version.
    const ttl = Math.max(1, Math.max(until, lease.version + 1) - Date.parse(lease.computedAt));
    return (
      (await this.redis.eval(
        commit,
        2,
        key(userId),
        DUE,
        expected,
        lease.version,
        lease.signature,
        lease.computedAt,
        lease.validUntil,
        lease.due,
        userId,
        until,
        ttl,
      )) === 1
    );
  }
  dueCount(now: Date) {
    return this.redis.zcount(DUE, '-inf', +now);
  }
  async removeMissing(userId: string) {
    await this.redis.eval(
      "if redis.call('EXISTS',KEYS[1]) == 0 then return redis.call('ZREM',KEYS[2],ARGV[1]) end",
      2,
      key(userId),
      DUE,
      userId,
    );
  }
  due(now: Date, offset: number, limit: number) {
    return this.redis.zrangebyscore(DUE, '-inf', +now, 'LIMIT', offset, limit);
  }
  // Safe cleanup only for a deleted owner; no published version is ever reused for a live user.
  async forget(userId: string) {
    await this.redis.multi().del(key(userId)).zrem(DUE, userId).exec();
  }
}
