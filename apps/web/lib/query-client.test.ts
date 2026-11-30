import { describe, expect, it } from 'vitest';
import { createQueryClient, shouldRetryQuery } from './query-client';

describe('query policy', () => {
  it('uses a thirty-second freshness window and refetches on focus', () => {
    expect(createQueryClient().getDefaultOptions().queries).toMatchObject({
      staleTime: 30_000,
      refetchOnWindowFocus: true,
    });
  });
  it('retries transient failures once, never catalog or HTTP 4xx', () => {
    expect(shouldRetryQuery(0, new Error('offline'))).toBe(true);
    expect(shouldRetryQuery(1, new Error('offline'))).toBe(false);
    expect(shouldRetryQuery(0, new Response(null, { status: 429 }))).toBe(false);
    expect(
      shouldRetryQuery(0, { error: { code: 'FORBIDDEN', message: 'x', requestId: '1' } }),
    ).toBe(false);
    expect(shouldRetryQuery(0, new Response(null, { status: 503 }))).toBe(true);
  });
});
