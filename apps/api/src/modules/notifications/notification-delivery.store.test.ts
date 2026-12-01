import type Redis from 'ioredis';
import { describe, expect, it } from 'vitest';
import {
  NotificationDeliveryStore,
  countWithinWindow,
  isExpiredDeferral,
} from './notification-delivery.store';

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);

/** Minimal sorted-set stand-in for the Redis calls the store makes. */
class FakeRedis {
  private readonly sets = new Map<string, Map<string, number>>();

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

  async zadd(key: string, score: number, member: string): Promise<void> {
    this.set(key).set(member, score);
  }

  async zrange(key: string, start: number, stop: number): Promise<string[]> {
    const sorted = [...this.set(key)].sort((a, b) => a[1] - b[1]).map(([member]) => member);
    return stop === -1 ? sorted.slice(start) : sorted.slice(start, stop + 1);
  }

  async del(key: string): Promise<void> {
    this.sets.delete(key);
  }
}

const store = () => new NotificationDeliveryStore(new FakeRedis() as unknown as Redis);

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
    const delivery = store();
    for (let index = 0; index < 3; index += 1) {
      expect(await delivery.isPushThrottled('user-1', NOW + index)).toBe(false);
      await delivery.recordPushDelivery('user-1', NOW + index);
    }
    expect(await delivery.isPushThrottled('user-1', NOW + 3)).toBe(true);
    // After the window passes the budget is available again.
    expect(await delivery.isPushThrottled('user-1', NOW + 5 * HOUR)).toBe(false);
    // Another user is unaffected.
    expect(await delivery.isPushThrottled('user-2', NOW + 3)).toBe(false);
  });

  it('flushes deferred pushes in creation order, dropping expired ones', async () => {
    const delivery = store();
    await delivery.defer('user-1', {
      type: 'GOAL_ACHIEVED',
      params: { n: 1 },
      createdAt: NOW - 2 * HOUR,
    });
    await delivery.defer('user-1', {
      type: 'GOAL_ACHIEVED',
      params: { n: 2 },
      createdAt: NOW - 3 * HOUR,
    });
    await delivery.defer('user-1', {
      type: 'GOAL_ACHIEVED',
      params: { n: 3 },
      createdAt: NOW - 13 * HOUR,
    });

    const items = await delivery.takeDeferred('user-1', NOW);
    expect(items.map((item) => item.params.n)).toEqual([2, 1]);
    expect(await delivery.takeDeferred('user-1', NOW)).toEqual([]);
  });
});
