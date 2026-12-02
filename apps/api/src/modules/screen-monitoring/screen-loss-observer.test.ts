import { expect, it, vi } from 'vitest';
import { observedBindingsAtLoss, ScreenLossObserver } from './screen-loss-observer';
import type { BoundBrowser } from './screen-binding-store';

it('a late secondary cleanup covers the old primary but never a live or newer replacement', async () => {
  const record = (id: string, source: string, attachedAt: number) =>
    ({ id, host: 'host', source, attachedAt, device: 'dev' }) as BoundBrowser;
  const rows = [
    record('old', 'primary', 5),
    record('other', 'live', 5),
    record('replaced', 'before-retry', 11),
  ];
  expect([
    ...(await observedBindingsAtLoss(rows, 'standby', 'dev', true, 10, async (s) => s === 'live')),
  ]).toEqual(['old']);
  expect([
    ...(await observedBindingsAtLoss(rows, 'standby', 'dev', false, 10, async () => false)),
  ]).toEqual([]);
});

it('retries the same observation after the initial journal write fails and stops after success', async () => {
  vi.useFakeTimers();
  const runner = new ScreenLossObserver();
  try {
    const receipt = { id: 'original', cutoff: 100 };
    const store = vi
      .fn()
      .mockRejectedValueOnce(Error('Redis unavailable'))
      .mockResolvedValue(undefined);
    runner.journal(() => store(receipt));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(store.mock.calls).toEqual([[receipt], [receipt]]);
    runner.journal(() => Promise.reject(Error('still unavailable')));
    await vi.advanceTimersByTimeAsync(0);
    runner.onApplicationShutdown();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    runner.onApplicationShutdown();
    vi.useRealTimers();
  }
});
