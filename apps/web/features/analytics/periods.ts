import { getPeriodBounds, type GoalPeriod, type Weekday } from '@fokuslah/shared';

export type AnalyticsViewPeriod = 'DAY' | 'WEEK' | 'MONTH';

export interface AnalyticsRange {
  from: string;
  to: string;
  granularity: 'DAY' | 'WEEK';
  goalPeriod: GoalPeriod;
}

function parse(localDate: string): Date {
  const [year, month, day] = localDate.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

const iso = (date: Date) => date.toISOString().slice(0, 10);

/** The user's local date in their timezone (BR-GEN-03). */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Period switcher ranges in the user's timezone and with their week start.
 * BR-GEN-03/BR-GOAL-02: never derive these from the browser's local clock.
 */
export function rangeFor(
  view: AnalyticsViewPeriod,
  anchor: string,
  weekStartsOn: Weekday,
): AnalyticsRange {
  switch (view) {
    case 'DAY':
      return { from: anchor, to: anchor, granularity: 'DAY', goalPeriod: 'DAILY' };
    case 'WEEK': {
      const { startDate, endDate } = getPeriodBounds('WEEKLY', anchor, weekStartsOn);
      return { from: startDate, to: endDate, granularity: 'DAY', goalPeriod: 'WEEKLY' };
    }
    case 'MONTH': {
      const { startDate, endDate } = getPeriodBounds('MONTHLY', anchor, weekStartsOn);
      return { from: startDate, to: endDate, granularity: 'WEEK', goalPeriod: 'MONTHLY' };
    }
  }
}

export function shiftAnchor(view: AnalyticsViewPeriod, anchor: string, direction: -1 | 1): string {
  const date = parse(anchor);
  if (view === 'DAY') {
    date.setUTCDate(date.getUTCDate() + direction);
  } else if (view === 'WEEK') {
    date.setUTCDate(date.getUTCDate() + direction * 7);
  } else {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + direction);
    const lastDay = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
    ).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
  }
  return iso(date);
}
