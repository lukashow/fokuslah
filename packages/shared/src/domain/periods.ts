import type { GoalPeriod, Weekday } from '../enums';

/** A local-date range, inclusive, in `YYYY-MM-DD` form. */
export interface PeriodBounds {
  startDate: string;
  endDate: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseLocalDate(localDate: string): Date {
  const [year, month, day] = localDate.split('-').map(Number);
  if (!year || !month || !day) throw new Error(`Invalid local date: ${localDate}`);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatLocalDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, matching `Date#getUTCDay`. */
const WEEKDAY_INDEX: Record<Weekday, number> = {
  SUNDAY: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
};

/**
 * BR-GEN-03 / BR-GOAL-02: DAILY, WEEKLY (honouring `weekStartsOn`) and MONTHLY
 * bounds for a local date. Local dates are timezone-free `YYYY-MM-DD` strings,
 * so the arithmetic happens in UTC and never shifts across a DST change.
 */
export function getPeriodBounds(
  period: GoalPeriod,
  localDate: string,
  weekStartsOn: Weekday,
): PeriodBounds {
  const date = parseLocalDate(localDate);
  switch (period) {
    case 'DAILY':
      return { startDate: localDate, endDate: localDate };
    case 'WEEKLY': {
      const start = new Date(date);
      const offset = (date.getUTCDay() - WEEKDAY_INDEX[weekStartsOn] + 7) % 7;
      start.setUTCDate(start.getUTCDate() - offset);
      const end = new Date(start.getTime() + 6 * DAY_MS);
      return { startDate: formatLocalDate(start), endDate: formatLocalDate(end) };
    }
    case 'MONTHLY': {
      const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
      const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
      return { startDate: formatLocalDate(start), endDate: formatLocalDate(end) };
    }
  }
}

/**
 * TODO(M2-01): implement with the on-track vectors.
 *
 * BR-GOAL-03: expected progress fraction (0–1) for the period window that has
 * already elapsed at `now` in the user's timezone. Implemented in M2.
 */
export function getElapsedPeriodFraction(
  _period: GoalPeriod,
  _bounds: PeriodBounds,
  _now: Date,
  _timeZone: string,
): number {
  throw new Error('getElapsedPeriodFraction is implemented in M2');
}
