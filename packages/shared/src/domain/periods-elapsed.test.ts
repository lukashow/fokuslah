import { describe, expect, it } from 'vitest';
import { getElapsedPeriodFraction, getPeriodBounds } from './periods';

const utc = (iso: string) => new Date(`${iso}Z`);

describe('getElapsedPeriodFraction', () => {
  const bounds = getPeriodBounds('DAILY', '2026-12-02', 'MONDAY');

  it('is 0 before 08:00 and 1 after 22:00 local time', () => {
    expect(getElapsedPeriodFraction('DAILY', bounds, utc('2026-12-02T06:00:00'), 'UTC')).toBe(0);
    expect(getElapsedPeriodFraction('DAILY', bounds, utc('2026-12-02T23:00:00'), 'UTC')).toBe(1);
  });

  it('interpolates inside the 08:00–22:00 window', () => {
    expect(
      getElapsedPeriodFraction('DAILY', bounds, utc('2026-12-02T12:00:00'), 'UTC'),
    ).toBeCloseTo(4 / 14);
  });

  it('counts elapsed days for a week, today included', () => {
    const week = getPeriodBounds('WEEKLY', '2026-12-02', 'MONDAY');
    // Wednesday of a Monday–Sunday week: 3 of 7 days elapsed.
    expect(getElapsedPeriodFraction('WEEKLY', week, utc('2026-12-02T12:00:00'), 'UTC')).toBeCloseTo(
      3 / 7,
    );
  });
});
