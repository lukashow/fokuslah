import { SCHEDULING_STEP_MINUTES, WEEKDAYS, type Weekday } from '@fokuslah/shared';

/** Local calendar date `YYYY-MM-DD` in the user's timezone (BR-CAL-01). */
export type LocalDate = string;
/** Local wall-clock `HH:mm`. */
export type LocalTime = string;

const DAY_MINUTES = 24 * 60;
const DAY_MS = DAY_MINUTES * 60 * 1000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

interface WallParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallParts(instant: Date, timeZone: string): WallParts {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? '0');
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour'),
    minute: value('minute'),
    second: value('second'),
  };
}

/** UTC offset of `timeZone` at `instant`, in milliseconds (east positive). */
export function offsetMsAt(instant: Date, timeZone: string): number {
  const parts = wallParts(instant, timeZone);
  const wallAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const truncated = instant.getTime() - (instant.getTime() % 1000);
  return wallAsUtc - truncated;
}

export function parseLocalDate(localDate: LocalDate): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) throw new Error(`Invalid local date: ${localDate}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

export function formatLocalDate(parts: { year: number; month: number; day: number }): LocalDate {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

/** Add whole days to a local date without leaving the timezone-free calendar. */
export function addLocalDays(localDate: LocalDate, days: number): LocalDate {
  const parts = parseLocalDate(localDate);
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return formatLocalDate({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}

/** Inclusive list of local dates between `from` and `to`. */
export function eachLocalDate(from: LocalDate, to: LocalDate): LocalDate[] {
  const dates: LocalDate[] = [];
  for (let date = from; date <= to; date = addLocalDays(date, 1)) dates.push(date);
  if (dates.length === 0) throw new Error(`Invalid local date range: ${from}..${to}`);
  return dates;
}

/** Monday-first weekday of a local date (`WEEKDAYS` order). */
export function weekdayOfLocalDate(localDate: LocalDate): Weekday {
  const parts = parseLocalDate(localDate);
  const utcDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  return WEEKDAYS[(utcDay + 6) % 7];
}

/** `HH:mm` → minutes since local midnight. Throws on a malformed value. */
export function localTimeToMinutes(localTime: LocalTime): number {
  const match = /^(\d{2}):(\d{2})$/.exec(localTime);
  if (!match) throw new Error(`Invalid local time: ${localTime}`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) throw new Error(`Invalid local time: ${localTime}`);
  return hours * 60 + minutes;
}

export function minutesToLocalTime(minutes: number): LocalTime {
  const pad = (value: number) => String(value).padStart(2, '0');
  const normalized = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${pad(Math.floor(normalized / 60))}:${pad(normalized % 60)}`;
}

/** True when a local time sits on the 15-minute scheduling grid (BR-CAL-04). */
export function isOnSchedulingGrid(minutes: number): boolean {
  return minutes % SCHEDULING_STEP_MINUTES === 0;
}

/**
 * Resolve a local wall time to an instant (BR-CAL-01).
 *
 * - A non-existent local time (spring-forward gap) resolves to the first valid
 *   instant: the transition instant (e.g. Berlin 02:30 → 03:00 local).
 * - An ambiguous local time (autumn overlap) resolves to its first occurrence.
 */
export function resolveLocalMinutes(localDate: LocalDate, minutes: number, timeZone: string): Date {
  const days = Math.floor(minutes / DAY_MINUTES);
  const dayMinutes = minutes - days * DAY_MINUTES;
  const date = days === 0 ? localDate : addLocalDays(localDate, days);
  const parts = parseLocalDate(date);
  const wallMs = Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0) + dayMinutes * 60 * 1000;
  return resolveWallMs(wallMs, timeZone);
}

export function resolveLocalInstant(
  localDate: LocalDate,
  localTime: LocalTime,
  timeZone: string,
): Date {
  return resolveLocalMinutes(localDate, localTimeToMinutes(localTime), timeZone);
}

function resolveWallMs(wallMs: number, timeZone: string): Date {
  const before = offsetMsAt(new Date(wallMs - DAY_MS / 2), timeZone);
  const at = offsetMsAt(new Date(wallMs), timeZone);
  const after = offsetMsAt(new Date(wallMs + DAY_MS / 2), timeZone);
  const offsets = [...new Set([before, at, after])];

  const matches = offsets
    .map((offset) => wallMs - offset)
    .filter((instant) => instant + offsetMsAt(new Date(instant), timeZone) === wallMs);
  if (matches.length > 0) return new Date(Math.min(...matches));

  // No instant renders this wall time: it falls in a spring-forward gap. The
  // rule says to use the first valid instant, i.e. the transition itself.
  if (after > before) {
    let low = wallMs - DAY_MS / 2;
    let high = wallMs + DAY_MS / 2;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (offsetMsAt(new Date(middle), timeZone) === before) low = middle;
      else high = middle;
    }
    // Transitions land on whole seconds; snap away sub-second search noise.
    return new Date(Math.floor(high / 1000) * 1000);
  }
  return new Date(wallMs - at);
}

export function localDateOf(instant: Date, timeZone: string): LocalDate {
  const parts = wallParts(instant, timeZone);
  return formatLocalDate(parts);
}

export function localTimeOf(instant: Date, timeZone: string): LocalTime {
  const parts = wallParts(instant, timeZone);
  return minutesToLocalTime(parts.hour * 60 + parts.minute);
}

/** User-local date of `now`, matching BR-GEN-03. */
export function localToday(now: Date, timeZone: string): LocalDate {
  return localDateOf(now, timeZone);
}
