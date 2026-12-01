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

/** BR-GOAL-03: expected progress fraction (0–1) for the period window elapsed at `now`. */
export function getElapsedPeriodFraction(
  period: GoalPeriod,
  bounds: PeriodBounds,
  now: Date,
  timeZone: string,
): number {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  // Dates are timezone-free ISO strings, so lexical comparison is chronological.
  if (bounds.endDate < today) return 1;
  if (bounds.startDate > today) return 0;

  if (period === 'DAILY') {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
    const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0');
    const elapsed = hour * 60 + minute - 8 * 60; // local window 08:00–22:00
    return Math.min(1, Math.max(0, elapsed / (14 * 60)));
  }
  const start = Date.parse(`${bounds.startDate}T00:00:00Z`);
  const end = Date.parse(`${bounds.endDate}T00:00:00Z`);
  const current = Date.parse(`${today}T00:00:00Z`);
  const totalDays = Math.round((end - start) / DAY_MS) + 1;
  const elapsedDays = Math.min(totalDays, Math.max(1, Math.round((current - start) / DAY_MS) + 1));
  return Math.min(1, Math.max(0, elapsedDays / totalDays));
}
