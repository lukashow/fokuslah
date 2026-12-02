import type { z } from 'zod';
import type {
  AvailabilityWindowSchema,
  CalendarEventSchema,
  FlexibleBlockSchema,
  FlexiblePlacementSchema,
  FixedBlockSchema,
} from '@fokuslah/schemas';
import type {
  AvailabilityRow,
  CalendarEventRow,
  FlexibleBlockRow,
  FlexiblePlacementRow,
  FixedBlockRow,
} from './calendar.repository';

/** PostgreSQL `time` comes back as `HH:mm:ss`; the API contract is `HH:mm`. */
export function toLocalTime(value: string): string {
  return value.slice(0, 5);
}

export function toAvailabilityWindow(
  row: AvailabilityRow,
): z.input<typeof AvailabilityWindowSchema> {
  return {
    id: row.id,
    weekday: row.weekday,
    startTime: toLocalTime(row.startTime),
    endTime: toLocalTime(row.endTime),
    isPreferred: row.isPreferred,
    effectiveFrom: row.effectiveFrom,
    effectiveTo: row.effectiveTo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toFixedBlock(row: FixedBlockRow): z.input<typeof FixedBlockSchema> {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    weekdays: row.weekdays,
    startTime: toLocalTime(row.startTime),
    endTime: toLocalTime(row.endTime),
    effectiveFrom: row.effectiveFrom,
    effectiveTo: row.effectiveTo,
    color: row.color,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toFlexibleBlock(row: FlexibleBlockRow): z.input<typeof FlexibleBlockSchema> {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    durationMinutes: row.durationMinutes,
    timesPerWeek: row.timesPerWeek,
    allowedWeekdays: row.allowedWeekdays,
    windowStart: toLocalTime(row.windowStart),
    windowEnd: toLocalTime(row.windowEnd),
    color: row.color,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toFlexiblePlacement(
  row: FlexiblePlacementRow,
  hasConflict = false,
): z.input<typeof FlexiblePlacementSchema> {
  return {
    id: row.id,
    flexibleBlockId: row.flexibleBlockId,
    weekStart: row.weekStart,
    occurrence: row.occurrence,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    placedBy: row.placedBy,
    hasConflict,
  };
}

export function toCalendarEvent(row: CalendarEventRow): z.input<typeof CalendarEventSchema> {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    allDay: row.allDay,
    isCountdown: row.isCountdown,
    isBusy: row.isBusy,
    color: row.color,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
