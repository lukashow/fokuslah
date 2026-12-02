import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeepLatestThrottle } from './keep-latest';

describe('KeepLatestThrottle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('delivers at once, then only the latest message when the interval ends', () => {
    const delivered: number[] = [];
    const throttle = new KeepLatestThrottle<number>(
      5000,
      (v) => delivered.push(v),
      () => Date.now(),
    );
    throttle.push(1);
    throttle.push(2);
    throttle.push(3);
    expect(delivered).toEqual([1]);
    vi.advanceTimersByTime(5000);
    expect(delivered).toEqual([1, 3]);
  });

  it('never drops a message and stops after dispose', () => {
    const delivered: number[] = [];
    const throttle = new KeepLatestThrottle<number>(
      5000,
      (v) => delivered.push(v),
      () => Date.now(),
    );
    throttle.push(1);
    vi.advanceTimersByTime(6000);
    throttle.push(2);
    expect(delivered).toEqual([1, 2]);
    throttle.push(3);
    throttle.dispose();
    vi.advanceTimersByTime(10_000);
    expect(delivered).toEqual([1, 2]);
  });
});
