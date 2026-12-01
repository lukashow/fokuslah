import {
  ANALYTICS_BEST_HOUR_MIN_FOCUS_SECONDS,
  ANALYTICS_INSIGHTS_MAX,
  ANALYTICS_INSIGHTS_MIN_MONITORED_SESSIONS,
} from '../constants/limits';
import type { AnalyticsInsightCode } from '../enums';

/** One hour-of-day bucket (features/analytics.md FR-ANL-05). */
export interface AnalyticsHourBucket {
  hour: number;
  focusSeconds: number;
  productiveSeconds: number;
  violationSeconds: number;
  monitoredFocusSeconds: number;
  monitoredProductiveSeconds: number;
}

export interface AnalyticsHourHighlights {
  bestHour: number | null;
  worstHour: number | null;
}

export interface AnalyticsInsight {
  code: AnalyticsInsightCode;
  params: Record<string, string | number>;
  severity: 'INFO' | 'SUGGESTION';
}

export interface AnalyticsInsightInput {
  /** Ended monitored sessions in the last 30 days (FR-ANL-08). */
  monitoredSessionsLast30Days: number;
  hours: {
    buckets: readonly AnalyticsHourBucket[];
    bestHour: number | null;
    worstHour: number | null;
  };
  distractions: {
    topSource: { source: string; count: number; seconds: number } | null;
    sessionsWithViolations: number;
    avgTimeToFirstViolationSeconds: number | null;
    topTargets: readonly { target: string | null; count: number }[];
    violations: number;
  };
  comparison: { productivityDeltaPoints: number } | null;
  /** Average planned focus-phase length over the range, in seconds. */
  avgFocusPhaseSeconds: number | null;
  estimateAccuracy: { sampleSize: number; medianRatio: number } | null;
}

/** BR-PRD-05: one-decimal percentage, `null` when there is no focus time. */
export function productivityPercent(
  productiveSeconds: number,
  focusSeconds: number,
): number | null {
  if (focusSeconds <= 0) return null;
  return Math.round((productiveSeconds / focusSeconds) * 1000) / 10;
}

/** FR-ANL-09: monitored share of total focus time, 0–1. */
export function monitoredShare(monitoredFocusSeconds: number, focusSeconds: number): number {
  if (focusSeconds <= 0) return 0;
  return Math.round((monitoredFocusSeconds / focusSeconds) * 1000) / 1000;
}

/** FR-ANL-05: best/worst among buckets with ≥ 60 min focus. */
export function hourHighlights(buckets: readonly AnalyticsHourBucket[]): AnalyticsHourHighlights {
  const eligible = buckets.filter(
    (bucket) => bucket.focusSeconds >= ANALYTICS_BEST_HOUR_MIN_FOCUS_SECONDS,
  );
  if (eligible.length === 0) return { bestHour: null, worstHour: null };
  const rate = (bucket: AnalyticsHourBucket) =>
    bucket.monitoredFocusSeconds <= 0
      ? -1
      : bucket.monitoredProductiveSeconds / bucket.monitoredFocusSeconds;
  const sorted = [...eligible].sort((a, b) => rate(b) - rate(a) || a.hour - b.hour);
  return { bestHour: sorted[0]?.hour ?? null, worstHour: sorted[sorted.length - 1]?.hour ?? null };
}

export interface LocalHourSlice {
  localDate: string;
  hour: number;
  seconds: number;
}

function localHour(instant: number, timeZone: string): { localDate: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(new Date(instant));
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const hour = Number(value('hour')) % 24;
  return { localDate: `${value('year')}-${value('month')}-${value('day')}`, hour };
}

/**
 * Splits an absolute interval into local-hour slices in the user's timezone.
 * Boundaries are found by binary search so half-hour/45-minute offsets and DST
 * fallbacks attribute every second to its actual local hour.
 */
export function splitIntervalByLocalHour(
  start: Date,
  end: Date,
  timeZone: string,
): LocalHourSlice[] {
  const startMs = start.getTime();
  const endMs = end.getTime();
  if (!(endMs > startMs)) return [];
  const slices: LocalHourSlice[] = [];
  let cursor = startMs;
  while (cursor < endMs) {
    const current = localHour(cursor, timeZone);
    let low = cursor + 1;
    let high = Math.min(endMs, cursor + 2 * 60 * 60 * 1000);
    let boundary = high;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const at = localHour(mid, timeZone);
      if (at.localDate !== current.localDate || at.hour !== current.hour) {
        boundary = mid;
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }
    const next = Math.max(cursor + 1, boundary);
    slices.push({ ...current, seconds: (next - cursor) / 1000 });
    cursor = next;
  }
  return slices;
}

/** Median of a numeric list; `null` for an empty list. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? null;
  const left = sorted[middle - 1] ?? 0;
  const right = sorted[middle] ?? 0;
  return (left + right) / 2;
}

/**
 * FR-ANL-08 / §4.1: deterministic rules-based insights. Requires at least three
 * ended monitored sessions in the last 30 days, otherwise `[]`. The result is
 * capped at five and ordered trend → top source → informational → suggestions;
 * within a group the rule-table order is preserved.
 */
export function computeAnalyticsInsights(input: AnalyticsInsightInput): AnalyticsInsight[] {
  if (input.monitoredSessionsLast30Days < ANALYTICS_INSIGHTS_MIN_MONITORED_SESSIONS) return [];

  const trend: AnalyticsInsight[] = [];
  const topSource: AnalyticsInsight[] = [];
  const informational: AnalyticsInsight[] = [];
  const suggestions: AnalyticsInsight[] = [];

  const delta = input.comparison?.productivityDeltaPoints ?? null;
  if (delta !== null && Math.abs(delta) >= 5) {
    trend.push({
      code: delta > 0 ? 'PRODUCTIVITY_TREND_UP' : 'PRODUCTIVITY_TREND_DOWN',
      params: { deltaPoints: Math.round(Math.abs(delta) * 10) / 10 },
      severity: 'INFO',
    });
  }

  if (input.distractions.topSource && input.distractions.violations > 0) {
    const { source, count, seconds } = input.distractions.topSource;
    topSource.push({
      code: 'TOP_DISTRACTION_SOURCE',
      params: { source, count, seconds },
      severity: 'INFO',
    });
  }

  if (
    input.distractions.avgTimeToFirstViolationSeconds !== null &&
    input.distractions.sessionsWithViolations >= 3
  ) {
    informational.push({
      code: 'AVG_TIME_TO_FIRST_DISTRACTION',
      params: { seconds: Math.round(input.distractions.avgTimeToFirstViolationSeconds) },
      severity: 'INFO',
    });
  }
  if (input.hours.bestHour !== null) {
    informational.push({
      code: 'BEST_HOUR',
      params: { hour: input.hours.bestHour },
      severity: 'INFO',
    });
  }
  if (input.hours.worstHour !== null) {
    informational.push({
      code: 'WORST_HOUR',
      params: { hour: input.hours.worstHour },
      severity: 'INFO',
    });
  }

  const avgFirst = input.distractions.avgTimeToFirstViolationSeconds;
  if (
    avgFirst !== null &&
    input.avgFocusPhaseSeconds !== null &&
    input.avgFocusPhaseSeconds > 0 &&
    avgFirst < input.avgFocusPhaseSeconds * 0.5
  ) {
    const suggestedFocusMinutes = Math.max(15, Math.floor(avgFirst / 60 / 5) * 5);
    suggestions.push({
      code: 'SUGGEST_SHORTER_FOCUS',
      params: { suggestedFocusMinutes },
      severity: 'SUGGESTION',
    });
  }
  if (input.distractions.topSource?.source === 'PHONE_IN_HAND') {
    suggestions.push({ code: 'SUGGEST_PHONE_AWAY', params: {}, severity: 'SUGGESTION' });
  }
  const repeatedTarget = input.distractions.topTargets.find(
    (target) => target.target !== null && target.count >= 3,
  );
  if (repeatedTarget?.target) {
    suggestions.push({
      code: 'SUGGEST_BLOCK_SITE',
      params: { domain: repeatedTarget.target },
      severity: 'SUGGESTION',
    });
  }
  if (input.hours.bestHour !== null) {
    const focusTotal = input.hours.buckets.reduce((sum, bucket) => sum + bucket.focusSeconds, 0);
    const bestFocus = input.hours.buckets
      .filter((bucket) => bucket.hour === input.hours.bestHour)
      .reduce((sum, bucket) => sum + bucket.focusSeconds, 0);
    if (focusTotal > 0 && bestFocus / focusTotal < 0.3) {
      suggestions.push({
        code: 'SUGGEST_SCHEDULE_BEST_HOUR',
        params: { hour: input.hours.bestHour },
        severity: 'SUGGESTION',
      });
    }
  }
  if (
    input.estimateAccuracy &&
    input.estimateAccuracy.sampleSize >= 5 &&
    input.estimateAccuracy.medianRatio > 1.3
  ) {
    suggestions.push({
      code: 'ESTIMATES_TOO_LOW',
      params: { medianRatio: Math.round(input.estimateAccuracy.medianRatio * 10) / 10 },
      severity: 'SUGGESTION',
    });
  }

  return [...trend, ...topSource, ...informational, ...suggestions].slice(
    0,
    ANALYTICS_INSIGHTS_MAX,
  );
}
