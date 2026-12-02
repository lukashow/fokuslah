import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Redis from 'ioredis';
import type { ApiEnv } from '../../../config/env';
import { FakeClock } from '../../../common/clock/clock';
import { EnforcementRefreshQueue } from '../enforcement-refresh.queue';
const mock = vi.hoisted(() => ({ add: vi.fn(), upsertJobScheduler: vi.fn(), close: vi.fn() }));
vi.mock('bullmq', () => ({ Queue: vi.fn(() => mock) }));
const now = new Date('2026-12-01T14:00:00Z');
const make = (on: boolean, workers: boolean) =>
  new EnforcementRefreshQueue(
    { FEATURE_BROWSER_ENFORCEMENT: on, WORKERS_ENABLED: workers } as ApiEnv,
    { options: {} } as Redis,
    new FakeClock(now),
  );
describe('enforcement deadline producer', () => {
  beforeEach(() => vi.clearAllMocks());
  it('queues the exact deadline on an API node without a worker', async () => {
    const queue = make(true, false);
    await queue.onModuleInit();
    await queue.schedule('u', +now + 60_000);
    expect(mock.add).toHaveBeenCalledWith(
      'enforcement-deadline',
      { owner: 'u' },
      expect.objectContaining({ delay: 60_000, removeOnComplete: true }),
    );
    expect(mock.upsertJobScheduler).not.toHaveBeenCalled();
    await queue.onApplicationShutdown();
  });
  it('does not queue jobs or install a scheduler with browser flag off', async () => {
    const queue = make(false, true);
    await queue.onModuleInit();
    await queue.schedule('u', +now + 60_000);
    expect(mock.add).not.toHaveBeenCalled();
    expect(mock.upsertJobScheduler).not.toHaveBeenCalled();
  });
});
