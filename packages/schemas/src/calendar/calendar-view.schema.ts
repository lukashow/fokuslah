import {
  CALENDAR_UPDATE_REASONS,
  FIXED_BLOCK_CATEGORIES,
  FLEXIBLE_BLOCK_CATEGORIES,
  FLEXIBLE_PLACEMENT_SOURCES,
  FLEXIBLE_PLACEMENT_WARNINGS,
  TASK_BLOCK_STATUSES,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
import { CalendarColorSchema, CalendarLocalDateSchema } from './common.schema';
import { CalendarEventSchema } from './calendar-event.schema';

const instant = () => isoDateTime();

export const CalendarOccurrenceSchema = z.object({
  startsAt: instant(),
  endsAt: instant(),
});

export const AvailabilityOccurrenceSchema = CalendarOccurrenceSchema.extend({
  isPreferred: z.boolean(),
  isDefault: z.boolean(),
});

export type AvailabilityOccurrenceView = z.infer<typeof AvailabilityOccurrenceSchema>;

export const FixedOccurrenceSchema = CalendarOccurrenceSchema.extend({
  id: z.uuid(),
  title: z.string(),
  category: z.enum(FIXED_BLOCK_CATEGORIES),
  color: CalendarColorSchema,
});

export const FlexibleOccurrenceSchema = z.object({
  id: z.uuid(),
  flexibleBlockId: z.uuid(),
  title: z.string().max(60),
  category: z.enum(FLEXIBLE_BLOCK_CATEGORIES),
  color: CalendarColorSchema,
  weekStart: CalendarLocalDateSchema,
  occurrence: z.int().min(1).max(14),
  startsAt: instant().nullable(),
  endsAt: instant().nullable(),
  placedBy: z.enum(FLEXIBLE_PLACEMENT_SOURCES).nullable(),
  hasConflict: z.boolean(),
  warning: z.enum(FLEXIBLE_PLACEMENT_WARNINGS).nullable(),
});

export type FlexibleOccurrenceView = z.infer<typeof FlexibleOccurrenceSchema>;

/** FR-CAL-06: task blocks belong to M5-03; the view already carries the field. */
export const TaskBlockViewSchema = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  title: z.string().max(200),
  status: z.enum(TASK_BLOCK_STATUSES),
  startsAt: instant(),
  endsAt: instant(),
  isLocked: z.boolean(),
  outsideAvailability: z.boolean(),
});

export const CalendarSessionViewSchema = z.object({
  id: z.uuid(),
  startsAt: instant(),
  endsAt: instant(),
  productiveMinutes: z.int().nonnegative(),
  productivityPercent: z.number().min(0).max(100).nullable(),
});

/** `GET /calendar` aggregate (FR-CAL-02). */
export const CalendarViewSchema = z.object({
  from: CalendarLocalDateSchema,
  to: CalendarLocalDateSchema,
  availability: z.array(AvailabilityOccurrenceSchema),
  fixed: z.array(FixedOccurrenceSchema),
  events: z.array(CalendarEventSchema),
  flexible: z.array(FlexibleOccurrenceSchema),
  taskBlocks: z.array(TaskBlockViewSchema),
  sessions: z.array(CalendarSessionViewSchema),
  freeMinutesByDay: z.record(CalendarLocalDateSchema, z.int().nonnegative()),
});

export type CalendarView = z.infer<typeof CalendarViewSchema>;

export const FreeTimeIntervalSchema = CalendarOccurrenceSchema.extend({
  isPreferred: z.boolean(),
});

/** `GET /calendar/free-time` (FR-CAL-09). */
export const FreeTimeResponseSchema = z.object({
  from: CalendarLocalDateSchema,
  to: CalendarLocalDateSchema,
  intervals: z.array(FreeTimeIntervalSchema),
  totalMinutes: z.int().nonnegative(),
});

export type FreeTimeResponse = z.infer<typeof FreeTimeResponseSchema>;

/** Realtime `calendar:updated` payload (FR-CAL-08, realtime.md §4). */
export const CalendarUpdatedEventSchema = z.object({
  from: CalendarLocalDateSchema,
  to: CalendarLocalDateSchema,
  reason: z.enum(CALENDAR_UPDATE_REASONS),
});

export type CalendarUpdatedEvent = z.infer<typeof CalendarUpdatedEventSchema>;
