import { AI_QUOTA_SCREEN_CHECK } from '@fokuslah/shared';
import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import type { MeteredResult } from './quota.repository';
import { QuotaService } from './quota.service';

const day = '2026-05-30';
const clock = new FakeClock(new Date('2026-05-29T17:00:00Z'));
const success = () => Promise.resolve({ value: 'RELEVANT', inputTokens: 10, outputTokens: 3 });
function setup(timeout = 15_000) {
  let used = 0;
  const repository = {
    localDate: vi.fn(async () => day),
    used: vi.fn(async () => used),
    async run<T>(
      _owner: string,
      _day: string,
      limit: number,
      _ms: number,
      callback: () => Promise<MeteredResult<T>>,
    ) {
      if (used >= limit) throw new AppException('AI_QUOTA_EXCEEDED');
      const { value } = await callback();
      return { value, quota: { used: ++used, limit } };
    },
  };
  const redis = {
    get: vi.fn(async (): Promise<string | null> => null),
    eval: vi.fn(async () => null),
  };
  const service = new QuotaService(repository, redis, clock, {
    AI_QUOTA_SCREEN_CHECK,
    AI_TIMEOUT_MS: timeout,
  });
  return { service, repository, redis };
}

describe('daily screen quota', () => {
  it('bounds slow calls across owners before touching the DB; an abort releases capacity', async () => {
    const { service, repository, redis } = setup();
    const controllers = Array.from({ length: 4 }, () => new AbortController());
    const blocked = vi.fn(async () => new Promise<never>(() => {}));
    const waits = controllers.map((c, i) =>
      expect(service.runScreenCheck(String(i), blocked, c.signal)).rejects.toMatchObject({
        code: 'AI_PROVIDER_UNAVAILABLE',
      }),
    );
    await vi.waitFor(() => expect(blocked).toHaveBeenCalledTimes(4));
    await expect(service.runScreenCheck('other', success)).rejects.toMatchObject({
      code: 'AI_PROVIDER_UNAVAILABLE',
    });
    expect(repository.localDate).toHaveBeenCalledTimes(4);
    expect(redis.eval).not.toHaveBeenCalled();
    controllers[0]?.abort();
    await waits[0];
    await expect(service.runScreenCheck('other', success)).resolves.toHaveProperty('quota.used', 1);
    for (const c of controllers) c.abort();
    await Promise.all(waits);
  });
  it('only meters a validated success; internal retry plus a fresh confirmation cost two', async () => {
    const { service, redis } = setup();
    const failed = new AppException('AI_INVALID_OUTPUT');
    await expect(
      service.runScreenCheck('owner', async () => {
        throw failed;
      }),
    ).rejects.toBe(failed);
    expect(redis.eval).not.toHaveBeenCalled();
    const attempt = vi.fn().mockRejectedValueOnce(failed).mockImplementation(success);
    await service.runScreenCheck('owner', async () => {
      try {
        return await attempt();
      } catch {
        return await attempt();
      }
    });
    expect(await service.runScreenCheck('owner', success)).toEqual({
      value: 'RELEVANT',
      quota: { used: 2, limit: 600 },
    });
    expect(await service.screenStatus('owner')).toEqual({ used: 2, limit: 600 });
    expect(redis.eval).toHaveBeenCalledTimes(2);
  });
  it('does not dispatch on an exhausted owner/date; never trusts a high stale Redis counter alone', async () => {
    const { service, repository, redis } = setup();
    const call = vi.fn(success);
    redis.get.mockResolvedValue('999');
    repository.used.mockResolvedValueOnce(600).mockResolvedValueOnce(0);
    await expect(service.runScreenCheck('owner', call)).rejects.toMatchObject({
      code: 'AI_QUOTA_EXCEEDED',
    });
    expect(call).not.toHaveBeenCalled();
    expect(repository.localDate).toHaveBeenCalledWith('owner', clock.now());
    await expect(service.runScreenCheck('owner', call)).resolves.toHaveProperty('quota.used', 1);
    expect(redis.get).toHaveBeenCalledWith('ai:quota:SCREEN_CHECK:owner:' + day);
  });
  it('tolerates Redis read/write loss but fails closed before dispatch on DB read failure', async () => {
    const { service, redis, repository } = setup();
    const call = vi.fn(success);
    redis.get.mockRejectedValue(new Error('offline'));
    redis.eval.mockRejectedValue(new Error('offline'));
    await expect(service.runScreenCheck('owner', call)).resolves.toHaveProperty('quota.used', 1);
    repository.localDate.mockRejectedValue(new Error('db offline'));
    await expect(service.runScreenCheck('owner', call)).rejects.toThrow('db offline');
    expect(call).toHaveBeenCalledTimes(1);
  });
  it('releases a stuck provider call at the deadline with no charge', async () => {
    const { service, redis } = setup(30);
    let received: AbortSignal | undefined;
    await expect(
      service.runScreenCheck('owner', (signal) => {
        received = signal;
        return new Promise<never>(() => {});
      }),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
    expect(received?.aborted).toBe(true);
    expect(redis.eval).not.toHaveBeenCalled();
    expect(await service.screenStatus('owner')).toEqual({ used: 0, limit: 600 });
  });
});
