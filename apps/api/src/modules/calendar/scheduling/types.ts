import type { FlexiblePlacementSource, FlexiblePlacementWarning, Weekday } from '@fokuslah/shared';
import type { LocalDate, LocalTime } from './time';

/** A half-open instant range `[startsAt, endsAt)`. */
export interface Interval {
  startsAt: Date;
  endsAt: Date;
}

/** A recurring weekly template (availability window or fixed block). */
export interface RecurringRule {
  id?: string;
  weekdays: readonly Weekday[];
  startTime: LocalTime;
  endTime: LocalTime;
  effectiveFrom?: LocalDate | null;
  effectiveTo?: LocalDate | null;
}

/** One availability window: a single weekday in local time (domain-model §5.7). */
export interface AvailabilityRule {
  id?: string;
  weekday: Weekday;
  startTime: LocalTime;
  endTime: LocalTime;
  isPreferred: boolean;
  effectiveFrom?: LocalDate | null;
  effectiveTo?: LocalDate | null;
}

export type FixedBlockRule = RecurringRule;

export interface Occurrence extends Interval {
  sourceId?: string;
}

export interface AvailabilityOccurrence extends Occurrence {
  isPreferred: boolean;
  isDefault: boolean;
}

export interface FlexibleBlockRule {
  id: string;
  durationMinutes: number;
  timesPerWeek: number;
  allowedWeekdays: readonly Weekday[];
  windowStart: LocalTime;
  windowEnd: LocalTime;
  isActive: boolean;
}

export interface FlexiblePlacementState {
  flexibleBlockId: string;
  weekStart: LocalDate;
  occurrence: number;
  startsAt: Date | null;
  endsAt: Date | null;
  placedBy: FlexiblePlacementSource;
}

export interface PlannedFlexiblePlacement extends Interval {
  flexibleBlockId: string;
  weekStart: LocalDate;
  occurrence: number;
  startsAt: Date;
  endsAt: Date;
  placedBy: Extract<FlexiblePlacementSource, 'AUTO'>;
}

export interface UnplacedFlexibleOccurrence {
  flexibleBlockId: string;
  weekStart: LocalDate;
  occurrence: number;
  startsAt: null;
  endsAt: null;
  warning: FlexiblePlacementWarning;
}

export type FlexiblePlacementPlan = PlannedFlexiblePlacement | UnplacedFlexibleOccurrence;
