import { getPeriodBounds } from './periods';
import type { HabitFrequency, Weekday } from '../enums';

export interface HabitStreakInput {
  frequency: HabitFrequency;
  timesPerWeek?: number | null;
  timesPerMonth?: number | null;
  /** Check-in local dates, `YYYY-MM-DD`, oldest or unordered. */
  checkInDates: readonly string[];
  /** Today in the user's timezone. */
  today: string;
  weekStartsOn: Weekday;
}

export interface HabitStreak {
  currentStreak: number;
  longestStreak: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function addMonths(month: string, months: number): string {
  const [year, value] = month.split('-').map(Number);
  return new Date(Date.UTC(year, value - 1 + months, 1)).toISOString().slice(0, 7);
}

/**
 * BR-TLS-04: DAILY = consecutive days ending today or yesterday; WEEKLY =
 * consecutive weeks with >= timesPerWeek check-ins; MONTHLY = consecutive
 * months with >= timesPerMonth. The current incomplete week/month never
 * breaks the streak (it can extend it when already met).
 */
export function computeHabitStreak(input: HabitStreakInput): HabitStreak {
  const dates = [...new Set(input.checkInDates)].sort();
  if (input.frequency === 'DAILY') return dailyStreak(dates, input.today);

  const periods = new Map<string, number>();
  if (input.frequency === 'WEEKLY') {
    for (const date of dates) {
      const week = getPeriodBounds('WEEKLY', date, input.weekStartsOn).startDate;
      periods.set(week, (periods.get(week) ?? 0) + 1);
    }
    const target = input.timesPerWeek ?? 1;
    const current = getPeriodBounds('WEEKLY', input.today, input.weekStartsOn).startDate;
    return periodStreak(periods, target, current, (value) => addDays(value, -7));
  }

  for (const date of dates) {
    const month = date.slice(0, 7);
    periods.set(month, (periods.get(month) ?? 0) + 1);
  }
  const target = input.timesPerMonth ?? 1;
  return periodStreak(periods, target, input.today.slice(0, 7), (value) => addMonths(value, -1));
}

function dailyStreak(dates: string[], today: string): HabitStreak {
  const set = new Set(dates);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (set.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  let previous: string | undefined;
  for (const date of dates) {
    run = previous && addDays(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  return { currentStreak: current, longestStreak: Math.max(longest, current) };
}

function periodStreak(
  counts: Map<string, number>,
  target: number,
  currentPeriod: string,
  previous: (value: string) => string,
): HabitStreak {
  let current = 0;
  let cursor = currentPeriod;
  if ((counts.get(cursor) ?? 0) >= target) {
    current += 1;
    cursor = previous(cursor);
  } else {
    // The incomplete current period may be unmet without breaking the streak.
    cursor = previous(cursor);
  }
  while ((counts.get(cursor) ?? 0) >= target) {
    current += 1;
    cursor = previous(cursor);
  }

  const met = [...counts.entries()]
    .filter(([, count]) => count >= target)
    .map(([period]) => period)
    .sort();
  let longest = 0;
  let run = 0;
  let previousPeriod: string | undefined;
  for (const period of met) {
    run = previousPeriod && previous(previousPeriod) === period ? run + 1 : 1;
    longest = Math.max(longest, run);
    previousPeriod = period;
  }
  return { currentStreak: current, longestStreak: Math.max(longest, current) };
}
