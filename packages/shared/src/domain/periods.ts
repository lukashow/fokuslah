import type { GoalPeriod, Weekday } from '../enums';

/** A local-date range, inclusive, in `YYYY-MM-DD` form. */
export interface PeriodBounds {
  startDate: string;
  endDate: string;
}

/**
 * BR-GEN-03 / BR-GOAL-02: DAILY, WEEKLY (honouring `weekStartsOn`) and
 * MONTHLY bounds for a local date. Implemented in M2.
 */
export function getPeriodBounds(
  _period: GoalPeriod,
  _localDate: string,
  _weekStartsOn: Weekday,
): PeriodBounds {
  throw new Error('getPeriodBounds is implemented in M2');
}

/**
 * BR-GOAL-03: expected progress fraction (0–1) for the period window that has
 * already elapsed at `now` in the user's timezone. Implemented in M2.
 */
export function getElapsedPeriodFraction(
  _period: GoalPeriod,
  _bounds: PeriodBounds,
  _now: Date,
  _timeZone: string,
): number {
  throw new Error('getElapsedPeriodFraction is implemented in M2');
}
