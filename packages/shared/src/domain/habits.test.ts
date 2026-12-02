import { describe, expect, it } from 'vitest';
import { computeHabitStreak } from './habits';

const weekStartsOn = 'MONDAY' as const;

describe('BR-TLS-04 habit streaks', () => {
  it('AC-TLS-04: daily streak counts today and the two previous days', () => {
    expect(
      computeHabitStreak({
        frequency: 'DAILY',
        checkInDates: ['2026-03-02', '2026-03-03', '2026-03-04'],
        today: '2026-03-04',
        weekStartsOn,
      }),
    ).toEqual({ currentStreak: 3, longestStreak: 3 });
    expect(
      computeHabitStreak({
        frequency: 'DAILY',
        checkInDates: ['2026-03-02', '2026-03-04'],
        today: '2026-03-04',
        weekStartsOn,
      }),
    ).toEqual({ currentStreak: 1, longestStreak: 1 });
  });

  it('AC-TLS-05: weekly streak counts completed weeks and ignores the open one', () => {
    expect(
      computeHabitStreak({
        frequency: 'WEEKLY',
        timesPerWeek: 3,
        checkInDates: [
          '2026-02-17',
          '2026-02-18',
          '2026-02-19',
          '2026-02-24',
          '2026-02-25',
          '2026-02-26',
          '2026-03-02',
        ],
        today: '2026-03-04',
        weekStartsOn,
      }),
    ).toEqual({ currentStreak: 2, longestStreak: 2 });
  });

  it('AC-TLS-10: monthly streak counts completed months and ignores the open one', () => {
    expect(
      computeHabitStreak({
        frequency: 'MONTHLY',
        timesPerMonth: 4,
        checkInDates: [
          '2026-01-01',
          '2026-01-02',
          '2026-01-03',
          '2026-01-04',
          '2026-02-01',
          '2026-02-02',
          '2026-02-03',
          '2026-02-04',
          '2026-03-01',
        ],
        today: '2026-03-04',
        weekStartsOn,
      }),
    ).toEqual({ currentStreak: 2, longestStreak: 2 });
  });

  it('a met current week extends the streak', () => {
    expect(
      computeHabitStreak({
        frequency: 'WEEKLY',
        timesPerWeek: 2,
        checkInDates: ['2026-02-23', '2026-02-24', '2026-03-02', '2026-03-03'],
        today: '2026-03-04',
        weekStartsOn,
      }).currentStreak,
    ).toBe(2);
  });
});
