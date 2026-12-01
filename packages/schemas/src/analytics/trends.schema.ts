import { ANALYTICS_GRANULARITIES } from '@fokuslah/shared';
import { z } from 'zod';

export const AnalyticsTrendPointSchema = z.object({
  /** First local date of the bucket (DAY: the date, WEEK: the week start). */
  date: z.iso.date(),
  productiveSeconds: z.int().nonnegative(),
  focusSeconds: z.int().nonnegative(),
  productivityPercent: z.number().min(0).max(100).nullable(),
  /** Current target of the matching goal period, for the goal line. */
  goalMinutes: z.int().positive().nullable(),
});

export type AnalyticsTrendPoint = z.infer<typeof AnalyticsTrendPointSchema>;

/** FR-ANL-04: continuous, zero-filled DAY/WEEK series. */
export const AnalyticsTrendSchema = z.object({
  granularity: z.enum(ANALYTICS_GRANULARITIES),
  from: z.iso.date(),
  to: z.iso.date(),
  monitoredShare: z.number().min(0).max(1),
  points: z.array(AnalyticsTrendPointSchema),
});

export type AnalyticsTrend = z.infer<typeof AnalyticsTrendSchema>;
