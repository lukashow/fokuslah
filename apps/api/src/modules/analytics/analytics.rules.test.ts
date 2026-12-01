import { describe, expect, it } from 'vitest';
import {
  diffDaysInclusive,
  eachWeekStart,
  isAnalyticsRangeTooLarge,
  previousPeriodBounds,
} from './analytics.rules';

describe('analytics range rules', () => {
  it('counts days inclusively', () => {
    expect(diffDaysInclusive('2026-12-01', '2026-12-01')).toBe(1);
    expect(diffDaysInclusive('2026-12-01', '2026-12-07')).toBe(7);
  });

  it('AC-ANL-06 rejects a range longer than 366 days', () => {
    expect(isAnalyticsRangeTooLarge('2025-11-30', '2026-12-01')).toBe(true);
    expect(isAnalyticsRangeTooLarge('2025-12-01', '2026-12-01')).toBe(false);
    expect(isAnalyticsRangeTooLarge('2026-01-01', '2026-12-31')).toBe(false);
  });

  it('AC-ANL-03 lists consecutive week starts', () => {
    expect(eachWeekStart('2026-11-25', '2026-12-08', 'MONDAY')).toEqual([
      '2026-11-23',
      '2026-11-30',
      '2026-12-07',
    ]);
  });

  it('FR-ANL-07 derives the previous equivalent period', () => {
    expect(previousPeriodBounds('DAILY', '2026-12-01', 'MONDAY')).toEqual({
      startDate: '2026-11-30',
      endDate: '2026-11-30',
    });
    expect(previousPeriodBounds('WEEKLY', '2026-12-02', 'MONDAY')).toEqual({
      startDate: '2026-11-23',
      endDate: '2026-11-29',
    });
    expect(previousPeriodBounds('MONTHLY', '2026-12-15', 'MONDAY')).toEqual({
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    });
  });
});
