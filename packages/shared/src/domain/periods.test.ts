import { describe, expect, it } from 'vitest';
import { getElapsedPeriodFraction, getPeriodBounds } from './periods';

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

describe('getElapsedPeriodFraction (BR-GOAL-03)', () => {
  const now = new Date('2026-12-01T03:00:00.000Z'); // 11:00 Asia/Kuala_Lumpur

  it('treats a past daily window as fully elapsed and a future one as not started', () => {
    expect(
      getElapsedPeriodFraction(
        'DAILY',
        { startDate: '2026-11-30', endDate: '2026-11-30' },
        now,
        'Asia/Kuala_Lumpur',
      ),
    ).toBe(1);
    expect(
      getElapsedPeriodFraction(
        'DAILY',
        { startDate: '2026-12-02', endDate: '2026-12-02' },
        now,
        'Asia/Kuala_Lumpur',
      ),
    ).toBe(0);
  });

  it('uses the local clock only for today inside the 08:00–22:00 window', () => {
    expect(
      getElapsedPeriodFraction(
        'DAILY',
        { startDate: '2026-12-01', endDate: '2026-12-01' },
        now,
        'Asia/Kuala_Lumpur',
      ),
    ).toBeCloseTo(180 / 840);
  });

  it('clamps past and future multi-day periods', () => {
    expect(
      getElapsedPeriodFraction(
        'WEEKLY',
        { startDate: '2026-11-16', endDate: '2026-11-22' },
        now,
        'Asia/Kuala_Lumpur',
      ),
    ).toBe(1);
    expect(
      getElapsedPeriodFraction(
        'WEEKLY',
        { startDate: '2026-12-07', endDate: '2026-12-13' },
        now,
        'Asia/Kuala_Lumpur',
      ),
    ).toBe(0);
  });
});
