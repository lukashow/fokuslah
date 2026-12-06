import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
import {
  CalendarColorSchema,
  CalendarLocalDateSchema,
  CalendarLocalTimeSchema,
  CalendarWeekdaySchema,
  effectiveRangeOrdered,
} from './common.schema';
import { FIXED_BLOCK_CATEGORIES } from '@fokuslah/shared';

const availabilityFields = {
  weekday: CalendarWeekdaySchema,
  startTime: CalendarLocalTimeSchema,
  endTime: CalendarLocalTimeSchema,
  isPreferred: z.boolean(),
  effectiveFrom: CalendarLocalDateSchema.nullable().optional(),
  effectiveTo: CalendarLocalDateSchema.nullable().optional(),
};

/** One availability window (domain-model §5.7, BR-CAL-01/02). */
export const AvailabilityWindowSchema = z.object({
  id: z.uuid(),
  weekday: CalendarWeekdaySchema,
  startTime: CalendarLocalTimeSchema,
  endTime: CalendarLocalTimeSchema,
  isPreferred: z.boolean(),
  effectiveFrom: CalendarLocalDateSchema.nullable(),
  effectiveTo: CalendarLocalDateSchema.nullable(),
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});

export type AvailabilityWindow = z.infer<typeof AvailabilityWindowSchema>;

export const AvailabilityWindowInputSchema = z
  .strictObject(availabilityFields)
  .refine(effectiveRangeOrdered, {
    message: 'effectiveFrom must not be after effectiveTo',
    path: ['effectiveTo'],
  });

export type AvailabilityWindowInput = z.infer<typeof AvailabilityWindowInputSchema>;

/** `PUT /availability-windows` replaces the whole set (FR-CAL-03). */
export const ReplaceAvailabilityWindowsSchema = z.strictObject({
  // The service enforces AVAILABILITY_WINDOW_MAX; this is only a payload bound.
  windows: z.array(AvailabilityWindowInputSchema).max(1000),
});

export type ReplaceAvailabilityWindowsInput = z.infer<typeof ReplaceAvailabilityWindowsSchema>;

/**
 * `GET /availability-windows` (FR-CAL-03): an empty array means the user has no
 * windows and the default 08:00–22:00 availability applies (BR-CAL-02).
 */
export const AvailabilityWindowListSchema = z.array(AvailabilityWindowSchema);

export type AvailabilityWindowList = z.infer<typeof AvailabilityWindowListSchema>;

const fixedBlockFields = {
  title: z.string().trim().min(1).max(60),
  category: z.enum(FIXED_BLOCK_CATEGORIES),
  weekdays: z
    .array(CalendarWeekdaySchema)
    .min(1)
    .max(7)
    .refine((days) => new Set(days).size === days.length, { message: 'Weekdays must be unique' }),
  startTime: CalendarLocalTimeSchema,
  endTime: CalendarLocalTimeSchema,
  effectiveFrom: CalendarLocalDateSchema.nullable().optional(),
  effectiveTo: CalendarLocalDateSchema.nullable().optional(),
  color: CalendarColorSchema,
};

/** A recurring fixed block such as sleep or a class (domain-model §5.8). */
export const FixedBlockSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(60),
  category: z.enum(FIXED_BLOCK_CATEGORIES),
  weekdays: z.array(CalendarWeekdaySchema),
  startTime: CalendarLocalTimeSchema,
  endTime: CalendarLocalTimeSchema,
  effectiveFrom: CalendarLocalDateSchema.nullable(),
  effectiveTo: CalendarLocalDateSchema.nullable(),
  color: CalendarColorSchema,
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});

export type FixedBlock = z.infer<typeof FixedBlockSchema>;

export const CreateFixedBlockSchema = z
  .strictObject(fixedBlockFields)
  .refine(effectiveRangeOrdered, {
    message: 'effectiveFrom must not be after effectiveTo',
    path: ['effectiveTo'],
  });

export type CreateFixedBlockInput = z.infer<typeof CreateFixedBlockSchema>;

export const UpdateFixedBlockSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(60).optional(),
    category: z.enum(FIXED_BLOCK_CATEGORIES).optional(),
    weekdays: z
      .array(CalendarWeekdaySchema)
      .min(1)
      .max(7)
      .refine((days) => new Set(days).size === days.length, { message: 'Weekdays must be unique' })
      .optional(),
    startTime: CalendarLocalTimeSchema.optional(),
    endTime: CalendarLocalTimeSchema.optional(),
    effectiveFrom: CalendarLocalDateSchema.nullable().optional(),
    effectiveTo: CalendarLocalDateSchema.nullable().optional(),
    color: CalendarColorSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' });

export type UpdateFixedBlockInput = z.infer<typeof UpdateFixedBlockSchema>;

export const FixedBlockListSchema = z.array(FixedBlockSchema);

/** One commitment returned by document extraction; the user chooses which to add. */
export const FixedCommitmentSuggestionSchema = z.strictObject({
  title: z.string().trim().min(1).max(60),
  category: z.enum(FIXED_BLOCK_CATEGORIES),
  weekdays: z
    .array(CalendarWeekdaySchema)
    .min(1)
    .max(7)
    .refine((days) => new Set(days).size === days.length, { message: 'Weekdays must be unique' }),
  startTime: CalendarLocalTimeSchema,
  endTime: CalendarLocalTimeSchema,
  effectiveFrom: CalendarLocalDateSchema.nullable().optional(),
  effectiveTo: CalendarLocalDateSchema.nullable().optional(),
});

export type FixedCommitmentSuggestion = z.infer<typeof FixedCommitmentSuggestionSchema>;

export const FixedCommitmentExtractionSchema = z.strictObject({
  // The service enforces FIXED_COMMITMENT_EXTRACTION_MAX_ITEMS; this is only a payload bound.
  commitments: z.array(FixedCommitmentSuggestionSchema).max(1000),
});

export const FixedCommitmentExtractionResponseSchema = z.strictObject({
  commitments: z.array(FixedCommitmentSuggestionSchema).max(1000),
  quota: z.strictObject({
    used: z.int().nonnegative(),
    limit: z.int().positive(),
  }),
});

export type FixedCommitmentExtractionResponse = z.infer<
  typeof FixedCommitmentExtractionResponseSchema
>;
