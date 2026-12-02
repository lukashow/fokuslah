import { type Weekday } from '@fokuslah/shared';
import { expandAvailabilityWindows } from './expand';
import { overlaps } from './intervals';
import {
  addLocalDays,
  localDateOf,
  localTimeOf,
  weekdayOfLocalDate,
  type LocalDate,
  type LocalTime,
} from './time';
import type { AvailabilityRule } from './types';

const FAR_START = '2000-01-01';
const FAR_END = '2100-12-31';

export interface AvailabilityOverlap {
  firstIndex: number;
  secondIndex: number;
  startsOn: Weekday;
  startsAt: LocalTime;
  endsAt: LocalTime;
}

/**
 * FR-CAL-03: validates the weekly template *after expansion*, including
 * cross-midnight spill into the next weekday. Two windows only conflict where
 * both are effective (`effectiveFrom/To`), so disjoint semester ranges are
 * allowed; a one-day adjacency still counts because a night window can spill
 * into the other window's first day.
 */
export function findAvailabilityOverlaps(
  windows: readonly AvailabilityRule[],
): AvailabilityOverlap[] {
  const conflicts: AvailabilityOverlap[] = [];
  for (let firstIndex = 0; firstIndex < windows.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < windows.length; secondIndex += 1) {
      const range = comparisonRange(windows[firstIndex], windows[secondIndex]);
      if (!range) continue;
      // UTC keeps the comparison on wall-clock time and free of DST offsets.
      const left = expandAvailabilityWindows([windows[firstIndex]], {
        ...range,
        timeZone: 'UTC',
      });
      const right = expandAvailabilityWindows([windows[secondIndex]], {
        ...range,
        timeZone: 'UTC',
      });
      const hit = firstOverlap(left, right);
      if (!hit) continue;
      conflicts.push({
        firstIndex,
        secondIndex,
        startsOn: weekdayOfLocalDate(localDateOf(hit.startsAt, 'UTC')),
        startsAt: localTimeOf(hit.startsAt, 'UTC'),
        endsAt: localTimeOf(hit.endsAt, 'UTC'),
      });
    }
  }
  return conflicts;
}

interface DateRange {
  from: LocalDate;
  to: LocalDate;
}

/** The days on which both windows can be active, widened for night spill. */
function comparisonRange(left: AvailabilityRule, right: AvailabilityRule): DateRange | null {
  const start =
    (left.effectiveFrom ?? FAR_START) > (right.effectiveFrom ?? FAR_START)
      ? (left.effectiveFrom ?? FAR_START)
      : (right.effectiveFrom ?? FAR_START);
  const end =
    (left.effectiveTo ?? FAR_END) < (right.effectiveTo ?? FAR_END)
      ? (left.effectiveTo ?? FAR_END)
      : (right.effectiveTo ?? FAR_END);

  if (start > end && start !== addLocalDays(end, 1)) return null;
  const from = addLocalDays(start, -1);
  const twoWeeks = addLocalDays(from, 13);
  const to = addLocalDays(end, 1);
  return { from, to: to < twoWeeks ? to : twoWeeks };
}

function firstOverlap(
  left: readonly { startsAt: Date; endsAt: Date }[],
  right: readonly { startsAt: Date; endsAt: Date }[],
): { startsAt: Date; endsAt: Date } | null {
  for (const a of left) {
    for (const b of right) {
      if (!overlaps(a, b)) continue;
      return {
        startsAt: a.startsAt > b.startsAt ? a.startsAt : b.startsAt,
        endsAt: a.endsAt < b.endsAt ? a.endsAt : b.endsAt,
      };
    }
  }
  return null;
}
