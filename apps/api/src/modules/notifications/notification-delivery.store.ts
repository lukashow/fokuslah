import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import {
  NOTIFICATION_DEFERRAL_MAX_HOURS,
  NOTIFICATION_THROTTLE_MAX,
  NOTIFICATION_THROTTLE_WINDOW_HOURS,
  type NotificationType,
} from '@fokuslah/shared';
import type { NotificationParams } from '@fokuslah/schemas';
import { REDIS } from '../../infrastructure/redis/redis.module';

export interface DeferredPush {
  type: NotificationType;
  params: NotificationParams;
  createdAt: number;
  /** In-app row to update when the deferred push finally goes out. */
  notificationId?: string;
  /** Internal sorted-set member discriminator; never read by delivery logic. */
  seq?: number;
}

/** NR-04: number of normal push deliveries still inside the rolling window. */
export function countWithinWindow(
  timestamps: readonly number[],
  now: number,
  windowMs = NOTIFICATION_THROTTLE_WINDOW_HOURS * 60 * 60 * 1000,
): number {
  return timestamps.filter((timestamp) => now - timestamp < windowMs).length;
}

/** FR-NTF-07: a deferred push older than the ceiling is dropped, the in-app row stays. */
export function isExpiredDeferral(
  createdAt: number,
  now: number,
  maxHours = NOTIFICATION_DEFERRAL_MAX_HOURS,
): boolean {
  return now - createdAt > maxHours * 60 * 60 * 1000;
}

const SEQ_KEY = 'fokuslah:notif:seq';
const PUSH_TTL_SECONDS = NOTIFICATION_THROTTLE_WINDOW_HOURS * 60 * 60;
const DEFER_TTL_SECONDS = NOTIFICATION_DEFERRAL_MAX_HOURS * 60 * 60;
const pushKey = (userId: string) => `fokuslah:notif:push:${userId}`;
const deferKey = (userId: string) => `fokuslah:notif:defer:${userId}`;

/**
 * Redis state for NR-04 throttling and NR-03/FR-NTF-07 deferral. Push delivery
 * itself arrives with Web Push (M6-04); this store decides when it may happen.
 * Keys carry a TTL so an inactive or deleted user leaves nothing behind.
 */
@Injectable()
export class NotificationDeliveryStore {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** True when the user already received NOTIFICATION_THROTTLE_MAX normal pushes. */
  async isPushThrottled(userId: string, now: number): Promise<boolean> {
    const windowMs = PUSH_TTL_SECONDS * 1000;
    await this.redis.zremrangebyscore(pushKey(userId), '-inf', now - windowMs);
    const delivered = await this.redis.zcard(pushKey(userId));
    return delivered >= NOTIFICATION_THROTTLE_MAX;
  }

  async recordPushDelivery(userId: string, now: number): Promise<void> {
    const key = pushKey(userId);
    await this.redis.zadd(key, now, `${now}:${await this.nextSeq()}`);
    await this.redis.expire(key, PUSH_TTL_SECONDS);
  }

  async defer(userId: string, item: DeferredPush): Promise<void> {
    const key = deferKey(userId);
    const member = JSON.stringify({ ...item, seq: await this.nextSeq() });
    await this.redis.zadd(key, item.createdAt, member);
    await this.redis.expire(key, DEFER_TTL_SECONDS);
  }

  /**
   * Creation order, expired entries dropped, each entry removed exactly once.
   * ZPOPMIN is atomic, so a crash or a second flushing instance cannot replay a push.
   */
  async takeDeferred(userId: string, now: number): Promise<DeferredPush[]> {
    const items: DeferredPush[] = [];
    for (;;) {
      const popped = await this.redis.zpopmin(deferKey(userId), 100);
      if (popped.length === 0) break;
      // ioredis returns [member, score, member, score, …].
      for (let index = 0; index < popped.length; index += 2) {
        const member = popped[index];
        if (typeof member !== 'string') continue;
        try {
          const item = JSON.parse(member) as DeferredPush;
          if (!isExpiredDeferral(item.createdAt, now)) items.push(item);
        } catch {
          // Ignore unreadable members rather than blocking the flush.
        }
      }
    }
    return items;
  }

  /** Deterministic member discriminator: no Math.random in delivery state. */
  private async nextSeq(): Promise<number> {
    return this.redis.incr(SEQ_KEY);
  }
}
