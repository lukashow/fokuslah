import { describe, expect, it } from 'vitest';
import {
  addLocalDays,
  eachLocalDate,
  instantFromLocal,
  localDateIn,
  localTimeIn,
  monthGrid,
  splitAcrossDays,
  startOfMonth,
  weekStartOf,
} from './dates';

const BERLIN = 'Europe/Berlin';

describe('calendar date helpers', () => {
  it('moves dates and finds the week start', () => {
    expect(addLocalDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(weekStartOf('2026-01-01', 'MONDAY')).toBe('2025-12-29');
    expect(weekStartOf('2026-01-01', 'SUNDAY')).toBe('2025-12-28');
    expect(startOfMonth('2026-03-17')).toBe('2026-03-01');
    expect(eachLocalDate('2026-03-01', '2026-03-03')).toHaveLength(3);
  });

  it('builds a six-week month grid aligned to the week start', () => {
    const grid = monthGrid('2026-03-17', 'MONDAY');
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2026-02-23');
    expect(grid[41]).toBe('2026-04-05');
  });

  it('reads local dates and times across midnight', () => {
    expect(localDateIn(BERLIN, new Date('2026-03-01T23:30:00.000Z'))).toBe('2026-03-02');
    expect(localTimeIn(BERLIN, new Date('2026-03-01T23:30:00.000Z'))).toBe('00:30');
  });

  it('splits a cross-midnight occurrence per local day', () => {
    expect(splitAcrossDays('2026-03-02T22:00:00.000Z', '2026-03-03T01:00:00.000Z', 'UTC')).toEqual([
      { date: '2026-03-02', startMinutes: 1320, endMinutes: 1440 },
      { date: '2026-03-03', startMinutes: 0, endMinutes: 60 },
    ]);
  });

  it('resolves local wall times across DST', () => {
    expect(instantFromLocal('2026-03-29', 150, BERLIN).toISOString()).toBe(
      '2026-03-29T01:00:00.000Z',
    );
    expect(instantFromLocal('2026-10-25', 150, BERLIN).toISOString()).toBe(
      '2026-10-25T00:30:00.000Z',
    );
    expect(instantFromLocal('2026-03-02', 540, 'Asia/Kuala_Lumpur').toISOString()).toBe(
      '2026-03-02T01:00:00.000Z',
    );
  });
});
