import { DISTRACTION_CATEGORIES, DISTRACTION_SOURCES } from '@fokuslah/shared';
import { z } from 'zod';

export const AnalyticsSourceBreakdownSchema = z.object({
  source: z.enum(DISTRACTION_SOURCES),
  count: z.int().nonnegative(),
  seconds: z.int().nonnegative(),
});

export const AnalyticsCategoryBreakdownSchema = z.object({
  category: z.enum(DISTRACTION_CATEGORIES),
  count: z.int().nonnegative(),
  seconds: z.int().nonnegative(),
});

export const AnalyticsTopTargetSchema = z.object({
  target: z.string().min(1).max(255),
  count: z.int().nonnegative(),
  intercepts: z.int().nonnegative(),
});

/** FR-ANL-06: distraction breakdown over a range. */
export const AnalyticsDistractionsSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  totalViolations: z.int().nonnegative(),
  bySource: z.array(AnalyticsSourceBreakdownSchema),
  byCategory: z.array(AnalyticsCategoryBreakdownSchema),
  topTargets: z.array(AnalyticsTopTargetSchema).max(10),
  avgTimeToFirstViolationSeconds: z.number().nonnegative().nullable(),
  violationsPerFocusHour: z.number().nonnegative(),
});

export type AnalyticsDistractions = z.infer<typeof AnalyticsDistractionsSchema>;
