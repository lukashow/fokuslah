import {
  AVAILABILITY_WINDOW_MAX,
  CALENDAR_MAX_RANGE_DAYS,
  FIXED_BLOCK_MAX,
  FLEXIBLE_BLOCK_MAX,
  getPeriodBounds,
  type Weekday,
} from '@fokuslah/shared';
import { overlaps } from './scheduling/intervals';
import { eachLocalDate, type LocalDate } from './scheduling/time';
import type { Interval } from './scheduling/types';

/**
 * FR-CAL-02 / BR-CAL-09: display ranges are limited to 62 days; the calendar
 * API reports `CALENDAR_RANGE_TOO_LARGE`, not a validation error.
 */
export function isRangeAllowed(from: LocalDate, to: LocalDate): boolean {
  return eachLocalDate(from, to).length <= CALENDAR_MAX_RANGE_DAYS;
}

export type CalendarEntity = 'availability' | 'fixed' | 'flexible';

export function entityCap(kind: CalendarEntity): number {
  return kind === 'availability'
    ? AVAILABILITY_WINDOW_MAX
    : kind === 'fixed'
      ? FIXED_BLOCK_MAX
      : FLEXIBLE_BLOCK_MAX;
}

/** BR-CAL-05: a USER placement must not overlap fixed blocks, busy events or task blocks. */
export function hasSlotConflict(candidate: Interval, blocking: readonly Interval[]): boolean {
  return blocking.some((item) => overlaps(item, candidate));
}

/** Week containing `localDate`, aligned to the user's `weekStartsOn` (BR-CAL-09). */
export function weekStartOf(localDate: LocalDate, weekStartsOn: Weekday): LocalDate {
  return getPeriodBounds('WEEKLY', localDate, weekStartsOn).startDate;
}
