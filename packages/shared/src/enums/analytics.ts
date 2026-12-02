/** Analytics trend granularity (features/analytics.md FR-ANL-04). */
export const ANALYTICS_GRANULARITIES = ['DAY', 'WEEK'] as const;
export type AnalyticsGranularity = (typeof ANALYTICS_GRANULARITIES)[number];

/** Rules-based insight codes (features/analytics.md §4.1). */
export const ANALYTICS_INSIGHT_CODES = [
  'TOP_DISTRACTION_SOURCE',
  'AVG_TIME_TO_FIRST_DISTRACTION',
  'BEST_HOUR',
  'WORST_HOUR',
  'PRODUCTIVITY_TREND_UP',
  'PRODUCTIVITY_TREND_DOWN',
  'SUGGEST_SHORTER_FOCUS',
  'SUGGEST_PHONE_AWAY',
  'SUGGEST_BLOCK_SITE',
  'SUGGEST_SCHEDULE_BEST_HOUR',
  'SCHEDULE_ADHERENCE_LOW',
  'SCHEDULE_ADHERENCE_LOW',
  'ESTIMATES_TOO_LOW',
] as const;
export type AnalyticsInsightCode = (typeof ANALYTICS_INSIGHT_CODES)[number];

/** Insight severities rendered by the client (features/analytics.md FR-ANL-08). */
export const ANALYTICS_INSIGHT_SEVERITIES = ['INFO', 'SUGGESTION'] as const;
export type AnalyticsInsightSeverity = (typeof ANALYTICS_INSIGHT_SEVERITIES)[number];
