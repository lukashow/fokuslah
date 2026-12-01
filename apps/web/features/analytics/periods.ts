import {
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

export type AnalyticsViewPeriod = 'DAY' | 'WEEK' | 'MONTH';

export interface AnalyticsRange {
  from: string;
  to: string;
  granularity: 'DAY' | 'WEEK';
  goalPeriod: 'DAILY' | 'WEEKLY' | 'MONTHLY';
}

const iso = (date: Date) => format(date, 'yyyy-MM-dd');

/**
 * Period switcher ranges. Weeks start on Monday (the default preference) so the
 * client never needs a second profile read just to draw the chart.
 */
export function rangeFor(view: AnalyticsViewPeriod, anchor: Date): AnalyticsRange {
  switch (view) {
    case 'DAY':
      return { from: iso(anchor), to: iso(anchor), granularity: 'DAY', goalPeriod: 'DAILY' };
    case 'WEEK':
      return {
        from: iso(startOfWeek(anchor, { weekStartsOn: 1 })),
        to: iso(endOfWeek(anchor, { weekStartsOn: 1 })),
        granularity: 'DAY',
        goalPeriod: 'WEEKLY',
      };
    case 'MONTH':
      return {
        from: iso(startOfMonth(anchor)),
        to: iso(endOfMonth(anchor)),
        granularity: 'WEEK',
        goalPeriod: 'MONTHLY',
      };
  }
}

export function shiftAnchor(view: AnalyticsViewPeriod, anchor: Date, direction: -1 | 1): Date {
  const next = new Date(anchor);
  if (view === 'DAY') next.setDate(next.getDate() + direction);
  else if (view === 'WEEK') next.setDate(next.getDate() + direction * 7);
  else next.setMonth(next.getMonth() + direction);
  return next;
}
