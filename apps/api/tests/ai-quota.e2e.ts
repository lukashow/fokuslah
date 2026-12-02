import { randomUUID } from 'node:crypto';
import { aiUsage, createDb, userPreferences, users } from '@fokuslah/db';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { AI_QUOTA_SCREEN_CHECK, AI_SCREEN_TIMEOUT_MS } from '@fokuslah/shared';
import { eq } from 'drizzle-orm';
import Redis from 'ioredis';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../src/common/clock/clock';
import { AppException } from '../src/common/errors/app.exception';
import { QuotaRepository } from '../src/infrastructure/ai/quota.repository';
import { QuotaService } from '../src/infrastructure/ai/quota.service';
import { testTargets } from './fixtures/targets';

function latch() {
  let open = () => {};
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, wait };
}

describe('M4-01 real Redis and Postgres quota accounting (AC-SCR-05/13)', () => {
  // The global setup already rejected any alias of the app services. test-env then points
  // the worker's own DATABASE_URL/REDIS_URL to those validated targets.
  const { NODE_ENV, DATABASE_URL_TEST, REDIS_URL_TEST } = process.env;
  const targets = testTargets({ NODE_ENV, DATABASE_URL_TEST, REDIS_URL_TEST });
  if (
    NODE_ENV !== 'test' ||
    process.env.DATABASE_URL !== targets.database ||
    process.env.REDIS_URL !== targets.redis
  )
    throw new Error('Run quota integration checks only with the API e2e harness');
  const connection = createDb(targets.database);
  const db = connection.db;
  const redis = new Redis(targets.redis, { lazyConnect: true });
  const clock = new FakeClock();
  const service = () =>
    new QuotaService(new QuotaRepository(db), redis, clock, {
      AI_QUOTA_SCREEN_CHECK,
      AI_TIMEOUT_MS: AI_SCREEN_TIMEOUT_MS,
    });
  it('refuses a queued check on revocation without dispatch or charge', async () => {
    const id = await owner();
    const inFlight = latch(),
      release = latch(),
      queued = latch();
    const a = service().runScreenCheck(id, async () => {
      inFlight.open();
      await release.wait;
      return result();
    });
    await inFlight.wait;
    const repo = new QuotaRepository(db);
    const run = repo.run.bind(repo);
    vi.spyOn(repo, 'run').mockImplementation((...args) => {
      queued.open();
      return run(...args);
    });
    const b = new QuotaService(repo, redis, clock, {
      AI_QUOTA_SCREEN_CHECK,
      AI_TIMEOUT_MS: AI_SCREEN_TIMEOUT_MS,
    });
    const revoked = new AbortController();
    const callback = vi.fn(async () => result());
    const afterAbort = expect(b.runScreenCheck(id, callback, revoked.signal)).rejects.toMatchObject(
      { code: 'AI_PROVIDER_UNAVAILABLE' },
    );
    await queued.wait;
    revoked.abort('private reason');
    release.open();
    await Promise.all([a, afterAbort]);
    expect(callback).not.toHaveBeenCalled();
    expect(await rows(id)).toMatchObject([{ count: 1 }]);
  });
  it('discards a result racing an in-flight revocation and rolls back the slot', async () => {
    const id = await owner();
    const revoked = new AbortController();
    await expect(
      service().runScreenCheck(
        id,
        async (signal) => {
          revoked.abort('private reason');
          expect(signal.aborted).toBe(true);
          return result();
        },
        revoked.signal,
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
    expect(await rows(id)).toEqual([]);
  });
  const result = () => ({ value: 'IRRELEVANT', inputTokens: 7, outputTokens: 2 });
  async function owner(timezone = 'Asia/Kuala_Lumpur') {
    const id = randomUUID();
    await db.insert(users).values({
      id,
      email: id + '@example.test',
      passwordHash: 'test-fixture',
      displayName: 'test',
      role: 'ADMIN',
      termsVersion: 'test',
      termsAcceptedAt: clock.now(),
    });
    await db.insert(userPreferences).values({ ...DEFAULT_PREFERENCES, timezone, userId: id });
    return id;
  }
  const rows = (id: string) =>
    db.select().from(aiUsage).where(eq(aiUsage.userId, id)).orderBy(aiUsage.localDate);
  afterAll(async () => {
    redis.disconnect();
    await connection.close();
  });

  it('admits only one of two independent callers at 599, including an admin and a fresh confirmation', async () => {
    clock.setNow(new Date('2026-01-01T20:00:00Z'));
    const id = await owner();
    const localDate = '2026-01-02';
    await db.insert(aiUsage).values({ userId: id, feature: 'SCREEN_CHECK', localDate, count: 599 });
    const call = vi.fn(async () => result());
    const attempts = await Promise.allSettled([
      service().runScreenCheck(id, call),
      service().runScreenCheck(id, call),
    ]);
    expect(call).toHaveBeenCalledTimes(1);
    expect(attempts.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(attempts).toContainEqual({
      status: 'rejected',
      reason: expect.objectContaining({ code: 'AI_QUOTA_EXCEEDED' }),
    });
    expect(await rows(id)).toMatchObject([
      { localDate, count: 600, inputTokens: 7, outputTokens: 2 },
    ]);
    const key = 'ai:quota:SCREEN_CHECK:' + id + ':' + localDate;
    expect(await redis.get(key)).toBe('600');
    await redis.del(key); // evict only this test owner's hint
    await expect(service().runScreenCheck(id, call)).rejects.toMatchObject({
      code: 'AI_QUOTA_EXCEEDED',
    });
    expect(call).toHaveBeenCalledTimes(1);
  });
  it('rolls back failed and malformed calls; retries keep the last slot available', async () => {
    clock.setNow(new Date('2026-02-01T04:00:00Z'));
    const id = await owner();
    await expect(
      service().runScreenCheck(id, async () => {
        throw new AppException('AI_PROVIDER_UNAVAILABLE');
      }),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
    await expect(
      service().runScreenCheck(id, async () => ({ ...result(), inputTokens: -1 })),
    ).rejects.toMatchObject({ code: 'AI_INVALID_OUTPUT' });
    expect(await rows(id)).toEqual([]);
    const successes = await Promise.all([
      service().runScreenCheck(id, async () => result()),
      service().runScreenCheck(id, async () => result()),
    ]);
    expect(successes.map((r) => r.quota.used).sort()).toEqual([1, 2]);
    expect(await rows(id)).toMatchObject([{ count: 2, inputTokens: 14, outputTokens: 4 }]);
  });
  it('uses the dispatch-day in the stored zone across a 23h DST day and isolates owners', async () => {
    const id = await owner('America/New_York'),
      other = await owner('UTC');
    clock.setNow(new Date('2026-03-09T03:59:59Z'));
    await service().runScreenCheck(id, async () => {
      clock.advance(2000);
      return result();
    });
    expect(await service().screenStatus(id)).toEqual({ used: 0, limit: 600 });
    await service().runScreenCheck(id, async () => result());
    expect(await rows(id)).toMatchObject([
      { localDate: '2026-03-08', count: 1 },
      { localDate: '2026-03-09', count: 1 },
    ]);
    expect(await service().screenStatus(other)).toEqual({ used: 0, limit: 600 });
  });
});
