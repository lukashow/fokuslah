import { describe, expect, it } from 'vitest';
import {
  AnalyticsComparisonQuerySchema,
  AnalyticsRangeQuerySchema,
  AnalyticsTrendsQuerySchema,
} from './index';

describe('analytics range validation', () => {
  it('accepts an inclusive local-date range', () => {
    expect(AnalyticsRangeQuerySchema.parse({ from: '2026-11-01', to: '2026-11-30' })).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
    expect(
      AnalyticsRangeQuerySchema.safeParse({ from: '2026-11-30', to: '2026-11-30' }).success,
    ).toBe(true);
  });

  it('rejects from > to', () => {
    const result = AnalyticsRangeQuerySchema.safeParse({
      from: '2026-12-02',
      to: '2026-12-01',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a malformed date', () => {
    expect(
      AnalyticsRangeQuerySchema.safeParse({ from: '2026-13-01', to: '2026-12-01' }).success,
    ).toBe(false);
  });

  it('validates granularity and period enums', () => {
    expect(
      AnalyticsTrendsQuerySchema.safeParse({
        from: '2026-11-01',
        to: '2026-11-30',
        granularity: 'WEEK',
      }).success,
    ).toBe(true);
    expect(
      AnalyticsTrendsQuerySchema.safeParse({
        from: '2026-11-01',
        to: '2026-11-30',
        granularity: 'MONTH',
      }).success,
    ).toBe(false);
    expect(
      AnalyticsComparisonQuerySchema.safeParse({ period: 'DAILY', date: '2026-12-01' }).success,
    ).toBe(true);
  });
});
