import {
  ANALYTICS_MAX_RANGE_DAYS,
  getPeriodBounds,
  type GoalPeriod,
  type PeriodBounds,
  type Weekday,
} from '@fokuslah/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

function parse(localDate: string): Date {
  const [year, month, day] = localDate.split('-').map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
}

function format(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(localDate: string, days: number): string {
  return format(new Date(parse(localDate).getTime() + days * DAY_MS));
}

/** Inclusive day count; `2026-12-01..2026-12-01` is 1. */
export function diffDaysInclusive(from: string, to: string): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / DAY_MS) + 1;
}

/** FR-ANL-04 / AC-ANL-06: a range longer than 366 days is rejected. */
export function isAnalyticsRangeTooLarge(from: string, to: string): boolean {
  return diffDaysInclusive(from, to) > ANALYTICS_MAX_RANGE_DAYS;
}

export function eachDate(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) dates.push(cursor);
  return dates;
}

/** BR-GEN-03: consecutive week starts (honouring `weekStartsOn`) covering a range. */
export function eachWeekStart(from: string, to: string, weekStartsOn: Weekday): string[] {
  const weeks: string[] = [];
  let cursor = getPeriodBounds('WEEKLY', from, weekStartsOn).startDate;
  while (cursor <= to) {
    weeks.push(cursor);
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

/** FR-ANL-07: the equivalent window immediately before the current one. */
export function previousPeriodBounds(
  period: GoalPeriod,
  localDate: string,
  weekStartsOn: Weekday,
): PeriodBounds {
  const current = getPeriodBounds(period, localDate, weekStartsOn);
  switch (period) {
    case 'DAILY':
      return { startDate: addDays(current.startDate, -1), endDate: addDays(current.endDate, -1) };
    case 'WEEKLY':
      return { startDate: addDays(current.startDate, -7), endDate: addDays(current.endDate, -7) };
    case 'MONTHLY': {
      const previousDay = addDays(current.startDate, -1);
      return getPeriodBounds('MONTHLY', previousDay, weekStartsOn);
    }
  }
}
