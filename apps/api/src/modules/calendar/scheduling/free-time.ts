import { addLocalDays, eachLocalDate, resolveLocalMinutes, type LocalDate } from './time';
import {
  intersectIntervals,
  isCoveredByIntervals,
  subtractIntervals,
  totalMinutes,
} from './intervals';
import type { Interval } from './types';

export interface FreeTimeInput {
  /** Availability occurrences, already expanded for the requested range. */
  availability: readonly Interval[];
  /** Fixed blocks, busy events, flexible placements and PLANNED task blocks. */
  busy: readonly Interval[];
  from: LocalDate;
  to: LocalDate;
  timeZone: string;
  now: Date;
}

export interface FreeTimeResult {
  intervals: Interval[];
  totalMinutes: number;
  freeMinutesByDay: Record<LocalDate, number>;
}

/**
 * BR-CAL-03: free focus time is availability minus busy time minus the past.
 * The result is a sorted union of half-open intervals plus per-local-day totals.
 */
export function computeFreeTime(input: FreeTimeInput): FreeTimeResult {
  const { availability, busy, from, to, timeZone, now } = input;
  const rangeStart = resolveLocalMinutes(from, 0, timeZone);
  const rangeEnd = resolveLocalMinutes(addLocalDays(to, 1), 0, timeZone);

  const clippedAvailability = intersectIntervals(availability, [
    { startsAt: rangeStart, endsAt: rangeEnd },
  ]);
  const free = subtractIntervals(clippedAvailability, busy)
    .map((interval) => ({
      startsAt: interval.startsAt > now ? interval.startsAt : now,
      endsAt: interval.endsAt,
    }))
    .filter((interval) => interval.endsAt > interval.startsAt);

  const dates = eachLocalDate(from, to);
  const freeMinutesByDay: Record<LocalDate, number> = {};
  dates.forEach((localDate, index) => {
    const dayStart = resolveLocalMinutes(localDate, 0, timeZone);
    const dayEnd =
      index + 1 < dates.length ? resolveLocalMinutes(dates[index + 1], 0, timeZone) : rangeEnd;
    freeMinutesByDay[localDate] = totalMinutes(
      intersectIntervals(free, [{ startsAt: dayStart, endsAt: dayEnd }]),
    );
  });

  return { intervals: free, totalMinutes: totalMinutes(free), freeMinutesByDay };
}

/**
 * BR-CAL-04: a `USER` task block may fall outside free focus time; the stored
 * flag warns the user. `AUTO` blocks are never outside free time.
 */
export function isOutsideFreeTime(target: Interval, free: readonly Interval[]): boolean {
  return !isCoveredByIntervals(target, free);
}
