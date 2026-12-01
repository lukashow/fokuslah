import { GOAL_PERIODS } from '@fokuslah/shared';
import { z } from 'zod';

const ComparisonPeriodSchema = z.object({
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  productiveSeconds: z.int().nonnegative(),
  focusSeconds: z.int().nonnegative(),
  productivityPercent: z.number().min(0).max(100).nullable(),
});

/** FR-ANL-07: current vs previous equivalent period. */
export const AnalyticsComparisonSchema = z.object({
  period: z.enum(GOAL_PERIODS),
  current: ComparisonPeriodSchema,
  previous: ComparisonPeriodSchema,
  productiveSecondsDelta: z.int(),
  /** Null when either period has no monitored focus time to compare. */
  productivityPointsDelta: z.number().nullable(),
});

export type AnalyticsComparison = z.infer<typeof AnalyticsComparisonSchema>;
