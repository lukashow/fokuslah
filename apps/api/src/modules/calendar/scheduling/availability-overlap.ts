import { WEEKDAYS, type Weekday } from '@fokuslah/shared';
import { localTimeToMinutes, minutesToLocalTime, type LocalTime } from './time';
import type { AvailabilityRule } from './types';

const WEEK_MINUTES = 7 * 24 * 60;

export interface AvailabilityOverlap {
  firstIndex: number;
  secondIndex: number;
  startsOn: Weekday;
  startsAt: LocalTime;
  endsAt: LocalTime;
}

interface WallSpan {
  start: number;
  end: number;
}

/**
 * FR-CAL-03 / domain-model §5.7: windows of the same weekday must not overlap,
 * and a cross-midnight window must not run into the next day's windows.
 * Validation compares the recurring weekly template (wall-clock minutes), so
 * `effectiveFrom/To` do not hide a structural conflict.
 */
export function findAvailabilityOverlaps(
  windows: readonly AvailabilityRule[],
): AvailabilityOverlap[] {
  const spans = windows.map(spanOf);
  const overlaps: AvailabilityOverlap[] = [];
  for (let firstIndex = 0; firstIndex < windows.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < windows.length; secondIndex += 1) {
      const overlap = findPairOverlap(spans[firstIndex], spans[secondIndex]);
      if (!overlap) continue;
      const normalizedStart = ((overlap.start % WEEK_MINUTES) + WEEK_MINUTES) % WEEK_MINUTES;
      const normalizedEnd = normalizedStart + (overlap.end - overlap.start);
      overlaps.push({
        firstIndex,
        secondIndex,
        startsOn: WEEKDAYS[Math.floor(normalizedStart / (24 * 60))],
        startsAt: minutesToLocalTime(normalizedStart % (24 * 60)),
        endsAt: minutesToLocalTime(normalizedEnd % (24 * 60)),
      });
    }
  }
  return overlaps;
}

function spanOf(window: AvailabilityRule): WallSpan {
  const weekdayIndex = WEEKDAYS.indexOf(window.weekday);
  const startMinutes = localTimeToMinutes(window.startTime);
  const endMinutes = localTimeToMinutes(window.endTime);
  const duration = (endMinutes - startMinutes + 24 * 60) % (24 * 60) || 24 * 60;
  const start = weekdayIndex * 24 * 60 + startMinutes;
  return { start, end: start + duration };
}

function findPairOverlap(a: WallSpan, b: WallSpan): WallSpan | null {
  for (const shift of [-WEEK_MINUTES, 0, WEEK_MINUTES]) {
    const start = Math.max(a.start, b.start + shift);
    const end = Math.min(a.end, b.end + shift);
    if (start < end) return { start, end };
  }
  return null;
}
