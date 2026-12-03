import { dateFnsLocalizer } from 'react-big-calendar';
import { format, getDay, parse, startOfWeek } from 'date-fns';
import { enUS } from 'date-fns/locale';

/**
 * The Fokuslah! calendar localizer factory.
 *
 * react-big-calendar is deliberately given the date-fns English locale
 * (en-US): all visible strings come from next-intl keys instead, so the
 * locale here only affects internal AM/PM formatting which we override
 * through `formats` with our own 24-hour formatters.
 *
 * The week start follows the user's `weekStartsOn` preference (BR-GEN-03,
 * default Monday), so one localizer is built per week start and cached.
 */
const cache = new Map<number, ReturnType<typeof dateFnsLocalizer>>();

export function calendarLocalizerFor(weekStartsOn: number) {
  const cached = cache.get(weekStartsOn);
  if (cached) return cached;
  const localizer = dateFnsLocalizer({
    format,
    parse,
    startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: weekStartsOn as 0 | 1 | 2 | 3 | 4 | 5 | 6 }),
    getDay,
    locales: { 'en-US': enUS },
  });
  cache.set(weekStartsOn, localizer);
  return localizer;
}

/** Hour label for the time gutter, `HH:00` with 24-hour cycle. */
export const hourLabel = (date: Date): string =>
  `${String(date.getHours()).padStart(2, '0')}:00`;

/**
 * Build event-shaped objects for react-big-calendar from day segments.
 * `date` + `startMinutes`/`endMinutes` are wall times in the account
 * timezone; constructing with the browser-local constructor keeps the
 * wall time intact so RBC renders the account timezone, not the
 * browser's (matching the previous grid implementation).
 */
export function segmentToDateRange(segment: {
  date: string;
  startMinutes: number;
  endMinutes: number;
}): { start: Date; end: Date } {
  const [year, month, day] = segment.date.split('-').map(Number);
  const start = new Date(year, month - 1, day, 0, segment.startMinutes);
  const end = new Date(year, month - 1, day, 0, segment.endMinutes);
  return { start, end };
}

/**
 * Extract a wall-time `YYYY-MM-DD` + minutes-of-day from a react-big-calendar
 * slot Date (browser-local, same construction as {@link segmentToDateRange}).
 */
export function dateRangeToWall(date: Date): { date: string; minutes: number } {
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
  return { date: iso, minutes: date.getHours() * 60 + date.getMinutes() };
}

export type SegmentKind = 'availability' | 'fixed' | 'event' | 'flexible' | 'taskBlock';

export interface CalendarSegment {
  id: string;
  kind: SegmentKind;
  title: string;
  date: string;
  startMinutes: number;
  endMinutes: number;
  isPreferred?: boolean;
  isDefault?: boolean;
  placedBy?: 'AUTO' | 'USER';
  warning?: string | null;
  hasConflict?: boolean;
  status?: string;
  taskId?: string;
  outsideAvailability?: boolean;
}

/** Event wrapper class per segment kind, matching the CSS layer. */
export function segmentClass(kind: SegmentKind, isPreferred?: boolean): string {
  if (kind === 'availability' && isPreferred) return 'rbc-event-week-availability-preferred';
  return `rbc-event-week-${kind}`;
}

export interface SegmentBadges {
  placedBy?: 'AUTO' | 'USER';
  hasConflict?: boolean;
  outsideAvailability?: boolean;
  warning?: string | null;
}

/** Show the auto/conflict/outside/unplaced badges (labels via i18n). */
export function segmentBadges(segment: SegmentBadges): {
  auto: boolean;
  conflict: boolean;
  outside: boolean;
  unplaced: boolean;
} {
  return {
    auto: segment.placedBy === 'AUTO',
    conflict: segment.hasConflict === true,
    outside: segment.outsideAvailability === true,
    unplaced: Boolean(segment.warning),
  };
}

const WEEKDAY_LABEL: Record<SegmentKind, string> = {
  availability: 'availability',
  fixed: 'fixed',
  event: 'event',
  flexible: 'flexible',
  taskBlock: 'taskBlock',
};
export const kindLabelKey = (kind: SegmentKind): string => WEEKDAY_LABEL[kind];
