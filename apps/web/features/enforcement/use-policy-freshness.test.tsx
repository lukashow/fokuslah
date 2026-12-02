// @vitest-environment jsdom
import { act, renderHook, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { usePolicyFreshness } from './use-policy-freshness';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it.each([false, true])(
  'stops reporting a cached policy at the first deadline without any network event (override=%s)',
  (override) => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const policy = {
      version: 1,
      validUntil: new Date(4000).toISOString(),
      ...(override && { unlock: { endsAt: new Date(2500).toISOString() } }),
    };
    const { result } = renderHook(() => usePolicyFreshness(policy));
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(override ? 1500 : 3000));
    expect(result.current).toBe(false);
  },
);
