import { WEEKDAYS, type Weekday } from '@fokuslah/shared';
import { describe, expect, it } from 'vitest';
import { findAvailabilityOverlaps } from './availability-overlap';
import { expandAvailabilityWindows, expandFixedBlocks } from './expand';
import { computeFreeTime } from './free-time';
import { isCoveredByIntervals, overlaps } from './intervals';
import { autoPlaceFlexibleOccurrences } from './placement';
import { addLocalDays, localDateOf, localTimeOf, resolveLocalInstant } from './time';
import type { AvailabilityRule, FixedBlockRule, Interval } from './types';

const ZONES = ['Europe/Berlin', 'America/New_York', 'Asia/Kuala_Lumpur'] as const;
/**
 * Monday-start weeks, including both 2026 transitions in Berlin and New York
 * and a plain week, so the properties exercise 23- and 25-hour days.
 */
const WEEK_STARTS = [
  '2026-01-05',
  '2026-03-02',
  '2026-03-23',
  '2026-06-01',
  '2026-10-19',
  '2026-10-26',
] as const;

/** Small deterministic LCG so failures reproduce. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

function pick<T>(next: () => number, values: readonly T[]): T {
  return values[Math.floor(next() * values.length)];
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function randomWindow(next: () => number): AvailabilityRule {
  const start = Math.floor(next() * 88) * 15; // 00:00 … 21:45
  const duration = (1 + Math.floor(next() * 16)) * 15; // 15 … 240 min
  const end = start + duration;
  return {
    weekday: pick(next, WEEKDAYS),
    startTime: `${pad(Math.floor(start / 60))}:${pad(start % 60)}`,
    endTime: `${pad(Math.floor((end % 1440) / 60))}:${pad(end % 60)}`,
    isPreferred: next() < 0.4,
  };
}

function weekdayOf(date: string): Weekday {
  const [year, month, day] = date.split('-').map(Number);
  return WEEKDAYS[(new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7];
}

describe('calendar scheduling properties across random weeks', () => {
  it('overlap detection matches per-pair brute-force expansion', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const next = random(seed);
      const windows = Array.from({ length: 1 + Math.floor(next() * 5) }, () => randomWindow(next));
      for (const timeZone of ZONES) {
        const weekStart = pick(next, WEEK_STARTS);
        const range = { from: weekStart, to: addLocalDays(weekStart, 7), timeZone };
        const expanded = windows.map((window) => expandAvailabilityWindows([window], range));
        const expectedPairs = new Set<string>();
        for (let left = 0; left < windows.length; left += 1) {
          for (let right = left + 1; right < windows.length; right += 1) {
            if (expanded[left].some((a) => expanded[right].some((b) => overlaps(a, b)))) {
              expectedPairs.add(`${left}:${right}`);
            }
          }
        }
        const detectedPairs = new Set(
          findAvailabilityOverlaps(windows).map(
            (overlap) => `${overlap.firstIndex}:${overlap.secondIndex}`,
          ),
        );
        expect(detectedPairs).toEqual(expectedPairs);
      }
    }
  });

  it('free time stays inside availability, avoids busy time and totals per day', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const next = random(seed);
      const timeZone = pick(next, ZONES);
      const weekStart = pick(next, WEEK_STARTS);
      const range = { from: weekStart, to: addLocalDays(weekStart, 6), timeZone };
      const windows = Array.from({ length: 1 + Math.floor(next() * 6) }, () => randomWindow(next));
      const availability = expandAvailabilityWindows(windows, range);
      const busy: Interval[] = Array.from({ length: Math.floor(next() * 5) }, () => {
        const date = addLocalDays(weekStart, Math.floor(next() * 7));
        const start = Math.floor(next() * 80) * 15;
        return {
          startsAt: resolveLocalInstant(
            date,
            `${pad(Math.floor(start / 60))}:${pad(start % 60)}`,
            timeZone,
          ),
          endsAt: resolveLocalInstant(
            date,
            `${pad(Math.floor((start + 60) / 60))}:${pad((start + 60) % 60)}`,
            timeZone,
          ),
        };
      });
      const free = computeFreeTime({
        availability,
        busy,
        ...range,
        timeZone,
        now: resolveLocalInstant(addLocalDays(weekStart, -1), '00:00', timeZone),
      });
      for (let index = 1; index < free.intervals.length; index += 1) {
        expect(free.intervals[index].startsAt >= free.intervals[index - 1].endsAt).toBe(true);
      }
      for (const interval of free.intervals) {
        expect(busy.some((item) => overlaps(item, interval))).toBe(false);
        expect(isCoveredByIntervals(interval, availability)).toBe(true);
      }
      const perDay = Object.values(free.freeMinutesByDay).reduce((a, b) => a + b, 0);
      expect(perDay).toBe(free.totalMinutes);
    }
  });

  it('placements stay on the grid, inside the window and clear of busy time', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const next = random(seed);
      const timeZone = pick(next, ZONES);
      const weekStart = pick(next, WEEK_STARTS);
      const range = { from: weekStart, to: addLocalDays(weekStart, 6), timeZone };
      const durationMinutes = (1 + Math.floor(next() * 8)) * 15;
      const windowStart = 8 * 60 + Math.floor(next() * 20) * 15;
      const windowEnd = Math.min(
        23 * 60,
        windowStart + durationMinutes + 60 + Math.floor(next() * 16) * 15,
      );
      const allowed = WEEKDAYS.filter(() => next() < 0.75);
      const fixed: FixedBlockRule[] = Array.from(
        { length: Math.floor(next() * 5) },
        (_, index) => ({
          id: `fix-${index}`,
          weekdays: [weekdayOf(addLocalDays(weekStart, Math.floor(next() * 7)))],
          startTime: `${pad(Math.floor(windowStart / 60))}:${pad(windowStart % 60)}`,
          endTime: `${pad(Math.floor(windowEnd / 60))}:${pad(windowEnd % 60)}`,
        }),
      );
      const busy: Interval[] = expandFixedBlocks(fixed, range);
      const availability = expandAvailabilityWindows([], range);
      const input = {
        blocks: [
          {
            id: 'flex',
            durationMinutes,
            timesPerWeek: 1 + Math.floor(next() * 4),
            allowedWeekdays: allowed.length ? allowed : WEEKDAYS,
            windowStart: `${pad(Math.floor(windowStart / 60))}:${pad(windowStart % 60)}`,
            windowEnd: `${pad(Math.floor(windowEnd / 60))}:${pad(windowEnd % 60)}`,
            isActive: true,
          },
        ],
        weekStarts: [weekStart],
        placements: [],
        busy,
        availability,
        now: resolveLocalInstant(addLocalDays(weekStart, -1), '00:00', timeZone),
        timeZone,
      };
      const { plans } = autoPlaceFlexibleOccurrences(input);
      for (const plan of plans) {
        if (!plan.startsAt || !plan.endsAt) continue;
        const plannedWeekday = weekdayOf(localDateOf(plan.startsAt, timeZone));
        expect((allowed.length ? allowed : WEEKDAYS).includes(plannedWeekday)).toBe(true);
        expect(plan.endsAt.getTime() - plan.startsAt.getTime()).toBe(durationMinutes * 60_000);
        expect(
          busy.some((item) => overlaps(item, { startsAt: plan.startsAt, endsAt: plan.endsAt })),
        ).toBe(false);
        const [hours, minutes] = localTimeOf(plan.startsAt, timeZone).split(':').map(Number);
        expect((hours * 60 + minutes) % 15).toBe(0);
        expect(hours * 60 + minutes).toBeGreaterThanOrEqual(windowStart);
        expect(hours * 60 + minutes).toBeLessThanOrEqual(windowEnd - durationMinutes);
      }
      expect(autoPlaceFlexibleOccurrences(input).plans).toEqual(plans);
    }
  });
});
