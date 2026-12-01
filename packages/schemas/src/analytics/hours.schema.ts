import { z } from 'zod';

export const AnalyticsHourBucketSchema = z.object({
  hour: z.int().min(0).max(23),
  focusSeconds: z.int().nonnegative(),
  productiveSeconds: z.int().nonnegative(),
  productivityPercent: z.number().min(0).max(100).nullable(),
  monitoredFocusSeconds: z.int().nonnegative(),
  monitoredProductiveSeconds: z.int().nonnegative(),
});

export type AnalyticsHourBucket = z.infer<typeof AnalyticsHourBucketSchema>;

/** FR-ANL-05: 24 hour buckets; best/worst only among ≥ 60 min focus. */
export const AnalyticsHoursSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  monitoredShare: z.number().min(0).max(1),
  buckets: z.array(AnalyticsHourBucketSchema).length(24),
  bestHour: z.int().min(0).max(23).nullable(),
  worstHour: z.int().min(0).max(23).nullable(),
});

export type AnalyticsHours = z.infer<typeof AnalyticsHoursSchema>;
