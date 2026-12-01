import type Redis from 'ioredis';
import { describe, expect, it } from 'vitest';
import {
  NotificationDeliveryStore,
  countWithinWindow,
  isExpiredDeferral,
} from '../notification-delivery.store';

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);

/** Minimal sorted-set stand-in for the Redis calls the store makes. */
class FakeRedis {
  private readonly sets = new Map<string, Map<string, number>>();
  private readonly counters = new Map<string, number>();
  readonly expiries = new Map<string, number>();

  private set(key: string): Map<string, number> {
    const existing = this.sets.get(key);
    if (existing) return existing;
    const created = new Map<string, number>();
    this.sets.set(key, created);
    return created;
  }

  async zremrangebyscore(key: string, min: string | number, max: string | number): Promise<void> {
    const lower = min === '-inf' ? -Infinity : Number(min);
    const upper = max === '+inf' ? Infinity : Number(max);
    for (const [member, score] of this.set(key)) {
      if (score >= lower && score <= upper) this.set(key).delete(member);
    }
  }

  async zcard(key: string): Promise<number> {
    return this.set(key).size;
  }

  async zadd(key: string, score: number, member: string): Promise<number> {
    this.set(key).set(member, score);
    return 1;
  }

  async zpopmin(key: string, count: number): Promise<(string | number)[]> {
    const sorted = [...this.set(key)].sort((a, b) => a[1] - b[1]).slice(0, count);
    const flat: (string | number)[] = [];
    for (const [member, score] of sorted) {
      flat.push(member, score);
      this.set(key).delete(member);
    }
    return flat;
  }

  async incr(key: string): Promise<number> {
    const next = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, next);
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    this.expiries.set(key, seconds);
    return 1;
  }

  async del(key: string): Promise<number> {
    this.sets.delete(key);
    return 1;
  }
}

const build = () => {
  const redis = new FakeRedis();
  return { store: new NotificationDeliveryStore(redis as unknown as Redis), redis };
};

describe('countWithinWindow', () => {
  it('counts only deliveries inside the rolling window', () => {
    expect(countWithinWindow([NOW - HOUR, NOW - 5 * HOUR], NOW)).toBe(1);
    expect(countWithinWindow([], NOW)).toBe(0);
  });
});

describe('isExpiredDeferral', () => {
  it('drops pushes older than twelve hours only', () => {
    expect(isExpiredDeferral(NOW - 11 * HOUR, NOW)).toBe(false);
    expect(isExpiredDeferral(NOW - 13 * HOUR, NOW)).toBe(true);
  });
});

describe('NotificationDeliveryStore', () => {
  it('throttles the fourth normal push inside four hours (NR-04)', async () => {
    const { store } = build();
    for (let index = 0; index < 3; index += 1) {
      expect(await store.isPushThrottled('user-1', NOW + index)).toBe(false);
      await store.recordPushDelivery('user-1', NOW + index);
    }
    expect(await store.isPushThrottled('user-1', NOW + 3)).toBe(true);
    expect(await store.isPushThrottled('user-1', NOW + 5 * HOUR)).toBe(false);
    expect(await store.isPushThrottled('user-2', NOW + 3)).toBe(false);
  });

  it('expires both Redis keys so inactive users leave no state', async () => {
    const { store, redis } = build();
    await store.recordPushDelivery('user-1', NOW);
    await store.defer('user-1', { type: 'GOAL_ACHIEVED', params: { n: 1 }, createdAt: NOW });

    expect(redis.expiries.get('fokuslah:notif:push:user-1')).toBe(4 * 60 * 60);
    expect(redis.expiries.get('fokuslah:notif:defer:user-1')).toBe(12 * 60 * 60);
  });

  it('flushes deferred pushes in creation order, dropping expired ones', async () => {
    const { store } = build();
    await store.defer('user-1', {
      type: 'GOAL_ACHIEVED',
      params: { n: 1 },
      createdAt: NOW - 2 * HOUR,
    });
    await store.defer('user-1', {
      type: 'GOAL_ACHIEVED',
      params: { n: 2 },
      createdAt: NOW - 3 * HOUR,
    });
    await store.defer('user-1', {
      type: 'GOAL_ACHIEVED',
      params: { n: 3 },
      createdAt: NOW - 13 * HOUR,
    });
    // Identical type, params and millisecond must not collapse into one member.
    await store.defer('user-1', {
      type: 'GOAL_ACHIEVED',
      params: { n: 4 },
      createdAt: NOW - 2 * HOUR,
    });

    const items = await store.takeDeferred('user-1', NOW);
    expect(items.map((item) => item.params.n)).toEqual([2, 1, 4]);
    // Entries are removed exactly once, so a second flush cannot replay them.
    expect(await store.takeDeferred('user-1', NOW)).toEqual([]);
  });
});
