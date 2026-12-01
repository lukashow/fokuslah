import { ANALYTICS_INSIGHT_CODES, ANALYTICS_INSIGHT_SEVERITIES } from '@fokuslah/shared';
import { z } from 'zod';

export const AnalyticsInsightSeveritySchema = z.enum(ANALYTICS_INSIGHT_SEVERITIES);

/** FR-ANL-08: deterministic rules-based insight rendered from i18n keys. */
export const AnalyticsInsightSchema = z.object({
  code: z.enum(ANALYTICS_INSIGHT_CODES),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
  severity: AnalyticsInsightSeveritySchema,
});

export type AnalyticsInsight = z.infer<typeof AnalyticsInsightSchema>;

export const AnalyticsInsightsSchema = z.array(AnalyticsInsightSchema).max(5);

export type AnalyticsInsights = z.infer<typeof AnalyticsInsightsSchema>;
