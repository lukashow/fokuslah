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

const pushKey = (userId: string) => `fokuslah:notif:push:${userId}`;
const deferKey = (userId: string) => `fokuslah:notif:defer:${userId}`;

/**
 * Redis state for NR-04 throttling and NR-03/FR-NTF-07 deferral. Push delivery
 * itself arrives with Web Push (M6-04); this store decides when it may happen.
 */
@Injectable()
export class NotificationDeliveryStore {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** True when the user already received NOTIFICATION_THROTTLE_MAX normal pushes. */
  async isPushThrottled(userId: string, now: number): Promise<boolean> {
    const windowMs = NOTIFICATION_THROTTLE_WINDOW_HOURS * 60 * 60 * 1000;
    await this.redis.zremrangebyscore(pushKey(userId), '-inf', now - windowMs);
    const delivered = await this.redis.zcard(pushKey(userId));
    return delivered >= NOTIFICATION_THROTTLE_MAX;
  }

  async recordPushDelivery(userId: string, now: number): Promise<void> {
    await this.redis.zadd(pushKey(userId), now, `${now}:${Math.random().toString(36).slice(2)}`);
  }

  async defer(userId: string, item: DeferredPush): Promise<void> {
    await this.redis.zadd(deferKey(userId), item.createdAt, JSON.stringify(item));
  }

  /** Creation order, expired entries dropped and every entry removed (FR-NTF-07). */
  async takeDeferred(userId: string, now: number): Promise<DeferredPush[]> {
    const key = deferKey(userId);
    const raw = await this.redis.zrange(key, 0, -1);
    await this.redis.del(key);
    const items: DeferredPush[] = [];
    for (const value of raw) {
      try {
        const item = JSON.parse(value) as DeferredPush;
        if (!isExpiredDeferral(item.createdAt, now)) items.push(item);
      } catch {
        // Ignore unreadable entries rather than blocking the flush.
      }
    }
    return items;
  }
}
