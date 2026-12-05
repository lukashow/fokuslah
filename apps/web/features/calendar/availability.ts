import { WEEKDAYS, type Weekday } from '@fokuslah/shared';

/** Minimal availability-window shape the setup screen edits. */
export interface AvailabilityWindowLike {
  weekday: Weekday;
  startTime: string;
  endTime: string;
}

export interface AvailabilityWindowOverlap {
  firstIndex: number;
  secondIndex: number;
}

const WEEK_MINUTES = WEEKDAYS.length * 24 * 60;
const DAY_MINUTES = 24 * 60;

const WEEKDAY_INDEX = new Map<Weekday, number>(WEEKDAYS.map((day, index) => [day, index]));

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * One window as a half-open `[start, end)` interval in minutes from Monday
 * 00:00. `endTime <= startTime` means the window ends on the next day
 * (BR-CAL-01), so the duration wraps over midnight.
 */
function toWeekInterval(window: AvailabilityWindowLike): { start: number; end: number } {
  const dayIndex = WEEKDAY_INDEX.get(window.weekday) ?? 0;
  const startOfDay = dayIndex * DAY_MINUTES;
  const start = startOfDay + minutesOf(window.startTime);
  const startMinutes = minutesOf(window.startTime);
  const endMinutes = minutesOf(window.endTime);
  const duration =
    endMinutes <= startMinutes
      ? endMinutes - startMinutes + DAY_MINUTES
      : endMinutes - startMinutes;
  return { start, end: start + duration };
}

/** Half-open overlap: touching endpoints do not conflict. */
function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * FR-CAL-03 client-side mirror of the server check: reports every pair of
 * availability windows that overlap after weekly expansion, including a
 * window spilling across midnight into the next weekday and the Sunday →
 * Monday wrap. Windows are a repeating weekly template, so both sides are
 * shifted by whole weeks before the comparison.
 */
export function findAvailabilityOverlaps(
  windows: readonly AvailabilityWindowLike[],
): AvailabilityWindowOverlap[] {
  const intervals = windows.map(toWeekInterval);
  const conflicts: AvailabilityWindowOverlap[] = [];
  for (let firstIndex = 0; firstIndex < intervals.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < intervals.length; secondIndex += 1) {
      const a = intervals[firstIndex];
      const b = intervals[secondIndex];
      // Durations are at most one day, so ±2 weeks covers every wrap.
      let hit = false;
      for (let shift = -2; shift <= 2 && !hit; shift += 1) {
        const offset = shift * WEEK_MINUTES;
        hit = overlaps(a, { start: b.start + offset, end: b.end + offset });
      }
      if (hit) conflicts.push({ firstIndex, secondIndex });
    }
  }
  return conflicts;
}
