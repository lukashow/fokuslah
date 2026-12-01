import { ANALYTICS_GRANULARITIES, GOAL_PERIODS } from '@fokuslah/shared';
import { z } from 'zod';

/** Analytics range queries are inclusive local dates (features/analytics.md §6). */
const AnalyticsRangeFields = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
});

export const AnalyticsRangeQuerySchema = AnalyticsRangeFields.refine(
  (query) => query.from <= query.to,
  { message: '`from` must not be after `to`', path: ['from'] },
);
export type AnalyticsRangeQuery = z.infer<typeof AnalyticsRangeQuerySchema>;

export const AnalyticsTrendsQuerySchema = AnalyticsRangeFields
  .extend({ granularity: z.enum(ANALYTICS_GRANULARITIES) })
  .refine((query) => query.from <= query.to, {
    message: '`from` must not be after `to`',
    path: ['from'],
  });
export type AnalyticsTrendsQuery = z.infer<typeof AnalyticsTrendsQuerySchema>;

export const AnalyticsOverviewQuerySchema = z.object({
  date: z.iso.date().optional(),
  period: z.enum(GOAL_PERIODS).default('DAILY'),
});
export type AnalyticsOverviewQuery = z.infer<typeof AnalyticsOverviewQuerySchema>;

export const AnalyticsComparisonQuerySchema = z.object({
  period: z.enum(GOAL_PERIODS),
  date: z.iso.date().optional(),
});
export type AnalyticsComparisonQuery = z.infer<typeof AnalyticsComparisonQuerySchema>;

/** FR-ANL-03: overview of one goal period containing `date`. */
export const AnalyticsOverviewSchema = z.object({
  period: z.enum(GOAL_PERIODS),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  productiveSeconds: z.int().nonnegative(),
  focusSeconds: z.int().nonnegative(),
  productivityPercent: z.number().min(0).max(100).nullable(),
  monitoredShare: z.number().min(0).max(1),
  targetMinutes: z.int().positive().nullable(),
  /** Raw percentage of the target, not capped at 100. */
  completionPercent: z.number().nonnegative().nullable(),
  /** Display value capped at 100. */
  completionPercentCapped: z.number().min(0).max(100).nullable(),
  onTrack: z.boolean().nullable(),
  /** BR-GOAL-01: display-only productive time of the active session. */
  live: z
    .object({
      sessionId: z.uuid(),
      productiveSeconds: z.int().nonnegative(),
      focusSeconds: z.int().nonnegative(),
    })
    .nullable(),
});

export type AnalyticsOverview = z.infer<typeof AnalyticsOverviewSchema>;
