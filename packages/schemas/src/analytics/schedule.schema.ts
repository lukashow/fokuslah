import { z } from 'zod';

export const AnalyticsScheduleSourceSchema = z.object({
  total: z.int().nonnegative(),
  done: z.int().nonnegative(),
  adherencePercent: z.int().min(0).max(100).nullable(),
});

/** FR-ANL-11 / AC-ANL-09: adherence over passed blocks, excluding CANCELLED. */
export const AnalyticsScheduleSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  totalPassed: z.int().nonnegative(),
  done: z.int().nonnegative(),
  cancelled: z.int().nonnegative(),
  adherencePercent: z.int().min(0).max(100).nullable(),
  missedMinutes: z.int().nonnegative(),
  bySource: z.object({
    USER: AnalyticsScheduleSourceSchema,
    AUTO: AnalyticsScheduleSourceSchema,
  }),
});

export type AnalyticsSchedule = z.infer<typeof AnalyticsScheduleSchema>;
