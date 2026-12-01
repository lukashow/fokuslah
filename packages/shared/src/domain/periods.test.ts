import { describe, expect, it } from 'vitest';
import { getPeriodBounds } from './periods';

describe('getPeriodBounds', () => {
  it('returns the same local date for a daily period', () => {
    expect(getPeriodBounds('DAILY', '2026-12-01', 'MONDAY')).toEqual({
      startDate: '2026-12-01',
      endDate: '2026-12-01',
    });
  });

  it('starts the week on the configured weekday', () => {
    // 2026-12-01 is a Tuesday.
    expect(getPeriodBounds('WEEKLY', '2026-12-01', 'MONDAY')).toEqual({
      startDate: '2026-11-30',
      endDate: '2026-12-06',
    });
    expect(getPeriodBounds('WEEKLY', '2026-12-01', 'SUNDAY')).toEqual({
      startDate: '2026-11-29',
      endDate: '2026-12-05',
    });
    expect(getPeriodBounds('WEEKLY', '2026-11-30', 'MONDAY')).toEqual({
      startDate: '2026-11-30',
      endDate: '2026-12-06',
    });
  });

  it('uses calendar months, including leap February', () => {
    expect(getPeriodBounds('MONTHLY', '2026-12-15', 'MONDAY')).toEqual({
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });
    expect(getPeriodBounds('MONTHLY', '2028-02-10', 'MONDAY')).toEqual({
      startDate: '2028-02-01',
      endDate: '2028-02-29',
    });
  });

  it('does not shift a week that spans a DST change', () => {
    expect(getPeriodBounds('WEEKLY', '2026-10-26', 'MONDAY')).toEqual({
      startDate: '2026-10-26',
      endDate: '2026-11-01',
    });
  });
});
