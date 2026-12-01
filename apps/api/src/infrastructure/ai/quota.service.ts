import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../redis/redis.module';
import { QuotaRepository, type MeteredResult } from './quota.repository';

const CACHE_TTL_SECONDS = 60 * 60; // Rebuildable hint only, not the length of a user's day.
// Per API process (one singleton per 10-connection DB pool): leave at least six connections
// for timers/auth and other short work. Never queue unadmitted image-bearing callbacks here.
const MAX_CONCURRENT_CHECKS = 4;
const recordCount = `
  local old = tonumber(redis.call('GET', KEYS[1])) or 0
  redis.call('SET', KEYS[1], math.max(old, tonumber(ARGV[1])), 'EX', ARGV[2])
`;

@Injectable()
export class QuotaService {
  private inFlight = 0;
  constructor(
    @Inject(QuotaRepository)
    private readonly repository: Pick<QuotaRepository, 'localDate' | 'used' | 'run'>,
    @Inject(REDIS) private readonly redis: Pick<Redis, 'get' | 'eval'>,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: Pick<ApiEnv, 'AI_QUOTA_SCREEN_CHECK' | 'AI_TIMEOUT_MS'>,
  ) {}

  async screenStatus(userId: string, at = this.clock.now()) {
    const day = await this.repository.localDate(userId, at);
    return { used: await this.repository.used(userId, day), limit: this.env.AI_QUOTA_SCREEN_CHECK };
  }

  /** Invoke once per fresh dispatch (including a fresh confirmation); schema retries live
   * inside the callback and are never billed as separate checks. Cache hits do not call this.
   */
  async runScreenCheck<T>(
    userId: string,
    call: (signal: AbortSignal) => Promise<MeteredResult<T>>,
    callerSignal?: AbortSignal,
  ) {
    if (this.inFlight >= MAX_CONCURRENT_CHECKS) throw new AppException('AI_PROVIDER_UNAVAILABLE');
    this.inFlight++;
    try {
      return await this.meterScreen(userId, call, callerSignal);
    } finally {
      this.inFlight--;
    }
  }

  private async meterScreen<T>(
    userId: string,
    call: (signal: AbortSignal) => Promise<MeteredResult<T>>,
    callerSignal?: AbortSignal,
  ) {
    const timeout = this.env.AI_TIMEOUT_MS;
    // One deadline also covers queue/admission time: don't run a stale provider call after a wait.
    const deadline = AbortSignal.timeout(timeout);
    const signal = callerSignal ? AbortSignal.any([deadline, callerSignal]) : deadline;
    const assertLive = () => {
      if (signal.aborted) throw new AppException('AI_PROVIDER_UNAVAILABLE');
    };
    assertLive();
    const day = await this.repository.localDate(userId, this.clock.now());
    const key = `ai:quota:SCREEN_CHECK:${userId}:${day}`;
    const limit = this.env.AI_QUOTA_SCREEN_CHECK;
    const hint = await withDeadline(signal, () => this.redis.get(key)).catch(() => null);
    assertLive();
    // Recheck Redis hints before denying: a restored/stale counter must not lock out a user.
    if (
      hint !== null &&
      Number(hint) >= limit &&
      (await this.repository.used(userId, day)) >= limit
    )
      throw new AppException('AI_QUOTA_EXCEEDED');
    const result = await this.repository.run(
      userId,
      day,
      limit,
      timeout,
      () => withDeadline(signal, call),
      () => this.clock.now(),
      assertLive,
    );
    // PostgreSQL already committed. A cache fault must not turn a billed success into a failure.
    await withDeadline(signal, () =>
      this.redis.eval(recordCount, 1, key, result.quota.used, CACHE_TTL_SECONDS),
    ).catch(() => undefined);
    return result;
  }
}

/** Racing the signal bounds the transaction even if the provider ignores cancellation. */
async function withDeadline<T>(
  signal: AbortSignal,
  call: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const unavailable = () => new AppException('AI_PROVIDER_UNAVAILABLE');
  if (signal.aborted) throw unavailable();
  let abort: (() => void) | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      abort = () => reject(unavailable());
      signal.addEventListener('abort', abort, { once: true });
    });
    return await Promise.race([timeout, call(signal)]);
  } finally {
    if (abort) signal.removeEventListener('abort', abort);
  }
}
