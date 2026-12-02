import {
  FLEXIBLE_BLOCK_CATEGORIES,
  FLEXIBLE_DEFAULT_WINDOW,
  FLEXIBLE_DURATION_MAX_MINUTES,
  FLEXIBLE_DURATION_MIN_MINUTES,
  FLEXIBLE_PLACEMENT_SOURCES,
  FLEXIBLE_TIMES_PER_WEEK_MAX,
  SCHEDULING_STEP_MINUTES,
  WEEKDAYS,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
import {
  CalendarColorSchema,
  CalendarLocalDateSchema,
  CalendarLocalTimeSchema,
  CalendarWeekdaySchema,
} from './common.schema';

const weekdays = () =>
  z
    .array(CalendarWeekdaySchema)
    .min(1)
    .max(7)
    .refine((days) => new Set(days).size === days.length, { message: 'Weekdays must be unique' });

const flexibleBlockFields = {
  title: z.string().trim().min(1).max(60),
  category: z.enum(FLEXIBLE_BLOCK_CATEGORIES),
  durationMinutes: z
    .int()
    .min(FLEXIBLE_DURATION_MIN_MINUTES)
    .max(FLEXIBLE_DURATION_MAX_MINUTES)
    .multipleOf(SCHEDULING_STEP_MINUTES),
  timesPerWeek: z.int().min(1).max(FLEXIBLE_TIMES_PER_WEEK_MAX),
  allowedWeekdays: weekdays().default([...WEEKDAYS]),
  windowStart: CalendarLocalTimeSchema.default(FLEXIBLE_DEFAULT_WINDOW.windowStart),
  windowEnd: CalendarLocalTimeSchema.default(FLEXIBLE_DEFAULT_WINDOW.windowEnd),
  color: CalendarColorSchema,
  isActive: z.boolean().default(true),
};

function windowOrdered(value: { windowStart?: string; windowEnd?: string }): boolean {
  return !value.windowStart || !value.windowEnd || value.windowStart < value.windowEnd;
}

/** A flexible block whose occurrences are auto-placed (domain-model §5.9, BR-CAL-06). */
export const FlexibleBlockSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(60),
  category: z.enum(FLEXIBLE_BLOCK_CATEGORIES),
  durationMinutes: z.int(),
  timesPerWeek: z.int(),
  allowedWeekdays: z.array(CalendarWeekdaySchema),
  windowStart: CalendarLocalTimeSchema,
  windowEnd: CalendarLocalTimeSchema,
  color: CalendarColorSchema,
  isActive: z.boolean(),
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});

export type FlexibleBlock = z.infer<typeof FlexibleBlockSchema>;

export const CreateFlexibleBlockSchema = z
  .strictObject(flexibleBlockFields)
  .refine(windowOrdered, { message: 'windowStart must be before windowEnd', path: ['windowEnd'] });

export type CreateFlexibleBlockInput = z.infer<typeof CreateFlexibleBlockSchema>;

export const UpdateFlexibleBlockSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(60).optional(),
    category: z.enum(FLEXIBLE_BLOCK_CATEGORIES).optional(),
    durationMinutes: z
      .int()
      .min(FLEXIBLE_DURATION_MIN_MINUTES)
      .max(FLEXIBLE_DURATION_MAX_MINUTES)
      .multipleOf(SCHEDULING_STEP_MINUTES)
      .optional(),
    timesPerWeek: z.int().min(1).max(FLEXIBLE_TIMES_PER_WEEK_MAX).optional(),
    allowedWeekdays: weekdays().optional(),
    windowStart: CalendarLocalTimeSchema.optional(),
    windowEnd: CalendarLocalTimeSchema.optional(),
    color: CalendarColorSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })
  .refine(windowOrdered, { message: 'windowStart must be before windowEnd', path: ['windowEnd'] });

export type UpdateFlexibleBlockInput = z.infer<typeof UpdateFlexibleBlockSchema>;

export const FlexibleBlockListSchema = z.array(FlexibleBlockSchema);

/** One occurrence of a flexible block (domain-model §5.10). */
export const FlexiblePlacementSchema = z.object({
  id: z.uuid(),
  flexibleBlockId: z.uuid(),
  weekStart: CalendarLocalDateSchema,
  occurrence: z.int().min(1).max(FLEXIBLE_TIMES_PER_WEEK_MAX),
  startsAt: isoDateTime().nullable(),
  endsAt: isoDateTime().nullable(),
  placedBy: z.enum(FLEXIBLE_PLACEMENT_SOURCES),
  /** BR-CAL-07: a locked USER placement now overlaps another item. */
  hasConflict: z.boolean(),
});

export type FlexiblePlacement = z.infer<typeof FlexiblePlacementSchema>;

/** `PUT /flexible-placements/:id` turns an occurrence into a locked USER slot. */
export const UpdateFlexiblePlacementSchema = z.strictObject({
  startsAt: z.iso.datetime({ offset: true }),
});

export type UpdateFlexiblePlacementInput = z.infer<typeof UpdateFlexiblePlacementSchema>;
