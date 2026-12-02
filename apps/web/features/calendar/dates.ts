import type { Weekday } from '@fokuslah/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local `YYYY-MM-DD` for an instant in the user's timezone (BR-GEN-03). */
export function localDateIn(timeZone: string, instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/** Local `HH:mm` for an instant in the user's timezone. */
export function localTimeIn(timeZone: string, instant: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);
}

export function addLocalDays(localDate: string, days: number): string {
  const [year, month, day] = localDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function localTimeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function minutesOfInstant(timeZone: string, instant: Date): number {
  const [hours, minutes] = localTimeIn(timeZone, instant).split(':').map(Number);
  return hours * 60 + minutes;
}

/** Inclusive list of local dates. */
export function eachLocalDate(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let date = from; date <= to; date = addLocalDays(date, 1)) dates.push(date);
  return dates;
}

const WEEKDAY_INDEX: Record<Weekday, number> = {
  SUNDAY: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
};

export function weekStartOf(localDate: string, weekStartsOn: Weekday): string {
  const [year, month, day] = localDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const offset = (date.getUTCDay() - WEEKDAY_INDEX[weekStartsOn] + 7) % 7;
  return addLocalDays(localDate, -offset);
}

/** The 6×7 day grid covering the month, starting on the user's week start. */
export function monthGrid(date: string, weekStartsOn: Weekday): string[] {
  const [year, month] = date.split('-').map(Number);
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  return eachLocalDate(
    weekStartOf(first, weekStartsOn),
    addLocalDays(weekStartOf(first, weekStartsOn), 41),
  );
}

export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function endOfMonth(date: string): string {
  const [year, month] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + months, day)).toISOString().slice(0, 10);
}

export function splitAcrossDays(
  startsAt: string,
  endsAt: string,
  timeZone: string,
): { date: string; startMinutes: number; endMinutes: number }[] {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const startDate = localDateIn(timeZone, start);
  const endDate = localDateIn(timeZone, end);
  const startMinutes = minutesOfInstant(timeZone, start);
  const endMinutes = minutesOfInstant(timeZone, end);
  if (startDate === endDate) {
    return [{ date: startDate, startMinutes, endMinutes }];
  }
  const pieces = [{ date: startDate, startMinutes, endMinutes: 1440 }];
  for (let date = addLocalDays(startDate, 1); date < endDate; date = addLocalDays(date, 1)) {
    pieces.push({ date, startMinutes: 0, endMinutes: 1440 });
  }
  pieces.push({ date: endDate, startMinutes: 0, endMinutes });
  return pieces.filter((piece) => piece.endMinutes > piece.startMinutes);
}

function offsetMsAt(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return (
    Date.UTC(
      value('year'),
      value('month') - 1,
      value('day'),
      value('hour'),
      value('minute'),
      value('second'),
    ) -
    (instant.getTime() - (instant.getTime() % 1000))
  );
}

/** Resolve a local wall time to an instant; DST gaps use the transition instant. */
export function instantFromLocal(localDate: string, minutes: number, timeZone: string): Date {
  const [year, month, day] = localDate.split('-').map(Number);
  const wall = Date.UTC(year, month - 1, day, 0, minutes);
  const before = offsetMsAt(new Date(wall - 12 * 60 * 60 * 1000), timeZone);
  const at = offsetMsAt(new Date(wall), timeZone);
  const after = offsetMsAt(new Date(wall + 12 * 60 * 60 * 1000), timeZone);
  const matches = [...new Set([before, at, after])]
    .map((offset) => wall - offset)
    .filter((instant) => instant + offsetMsAt(new Date(instant), timeZone) === wall);
  if (matches.length > 0) return new Date(Math.min(...matches));
  if (after > before) {
    let low = wall - 12 * 60 * 60 * 1000;
    let high = wall + 12 * 60 * 60 * 1000;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (offsetMsAt(new Date(middle), timeZone) === before) low = middle;
      else high = middle;
    }
    return new Date(Math.floor(high / 1000) * 1000);
  }
  return new Date(wall - at);
}
