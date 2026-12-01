import { describe, expect, it } from 'vitest';
import {
  computeAnalyticsInsights,
  hourHighlights,
  median,
  monitoredShare,
  productivityPercent,
  splitIntervalByLocalHour,
  type AnalyticsHourBucket,
  type AnalyticsInsightInput,
} from './analytics';

const bucket = (overrides: Partial<AnalyticsHourBucket> = {}): AnalyticsHourBucket => ({
  hour: 9,
  focusSeconds: 0,
  productiveSeconds: 0,
  violationSeconds: 0,
  monitoredFocusSeconds: 0,
  monitoredProductiveSeconds: 0,
  ...overrides,
});

const baseInput = (overrides: Partial<AnalyticsInsightInput> = {}): AnalyticsInsightInput => ({
  monitoredSessionsLast30Days: 3,
  hours: { buckets: [], bestHour: null, worstHour: null },
  distractions: {
    topSource: null,
    sessionsWithViolations: 0,
    avgTimeToFirstViolationSeconds: null,
    topTargets: [],
    violations: 0,
  },
  comparison: null,
  avgFocusPhaseSeconds: null,
  estimateAccuracy: null,
  ...overrides,
});

describe('FR-ANL-05 hour highlights', () => {
  it('ignores buckets with less than 60 minutes of focus', () => {
    const hours = [
      bucket({
        hour: 8,
        focusSeconds: 3599,
        monitoredFocusSeconds: 3599,
        monitoredProductiveSeconds: 100,
      }),
      bucket({
        hour: 9,
        focusSeconds: 3600,
        monitoredFocusSeconds: 3600,
        monitoredProductiveSeconds: 3600,
      }),
      bucket({
        hour: 10,
        focusSeconds: 4200,
        monitoredFocusSeconds: 4200,
        monitoredProductiveSeconds: 2100,
      }),
    ];
    expect(hourHighlights(hours)).toEqual({ bestHour: 9, worstHour: 10 });
  });

  it('returns nulls when no bucket qualifies', () => {
    expect(hourHighlights([bucket({ focusSeconds: 60 })])).toEqual({
      bestHour: null,
      worstHour: null,
    });
  });

  it('never highlights an unmonitored bucket (FR-ANL-09)', () => {
    const hours = [
      bucket({ hour: 9, focusSeconds: 3600, monitoredFocusSeconds: 0 }),
      bucket({
        hour: 10,
        focusSeconds: 3600,
        monitoredFocusSeconds: 1800,
        monitoredProductiveSeconds: 1800,
      }),
    ];
    expect(hourHighlights(hours)).toEqual({ bestHour: null, worstHour: null });
  });
});

describe('FR-ANL-09 monitored share and productivity', () => {
  it('computes one-decimal productivity and a null without focus', () => {
    expect(productivityPercent(1380, 1500)).toBe(92);
    expect(productivityPercent(0, 0)).toBeNull();
  });

  it('reports monitored share of focus time', () => {
    expect(monitoredShare(1800, 3600)).toBe(0.5);
    expect(monitoredShare(0, 0)).toBe(0);
  });
});

describe('AC-ANL-02 local hour splitting', () => {
  it('splits 09:40–10:20 Asia/Kuala_Lumpur into 20 minutes each', () => {
    const slices = splitIntervalByLocalHour(
      new Date('2026-12-01T01:40:00.000Z'),
      new Date('2026-12-01T02:20:00.000Z'),
      'Asia/Kuala_Lumpur',
    );
    expect(slices).toEqual([
      { localDate: '2026-12-01', hour: 9, seconds: 1200 },
      { localDate: '2026-12-01', hour: 10, seconds: 1200 },
    ]);
  });

  it('attributes a UTC instant to the next local date across midnight', () => {
    const slices = splitIntervalByLocalHour(
      new Date('2026-11-30T16:30:00.000Z'),
      new Date('2026-11-30T17:30:00.000Z'),
      'Asia/Kuala_Lumpur',
    );
    expect(slices).toEqual([
      { localDate: '2026-12-01', hour: 0, seconds: 1800 },
      { localDate: '2026-12-01', hour: 1, seconds: 1800 },
    ]);
  });
});

describe('AC-ANL-05 / FR-ANL-08 insight rules', () => {
  it('returns [] with fewer than three monitored sessions in 30 days', () => {
    expect(computeAnalyticsInsights(baseInput({ monitoredSessionsLast30Days: 2 }))).toEqual([]);
  });

  it('orders trend before top source before suggestions and caps at five (§4.1)', () => {
    const insights = computeAnalyticsInsights(
      baseInput({
        comparison: { productivityDeltaPoints: -7.5 },
        distractions: {
          topSource: { source: 'PHONE_IN_HAND', count: 4, seconds: 240 },
          sessionsWithViolations: 3,
          avgTimeToFirstViolationSeconds: 600,
          topTargets: [{ target: 'youtube.com', count: 4 }],
          violations: 4,
        },
        hours: {
          buckets: [bucket({ hour: 9, focusSeconds: 3600 })],
          bestHour: 9,
          worstHour: 9,
        },
        avgFocusPhaseSeconds: 1500,
        estimateAccuracy: { sampleSize: 5, medianRatio: 1.6 },
      }),
    );
    expect(insights.map((insight) => insight.code)).toEqual([
      'PRODUCTIVITY_TREND_DOWN',
      'TOP_DISTRACTION_SOURCE',
      'SUGGEST_SHORTER_FOCUS',
      'SUGGEST_PHONE_AWAY',
      'SUGGEST_BLOCK_SITE',
    ]);
  });

  it('places informational rules after the trend, top source and suggestions', () => {
    const insights = computeAnalyticsInsights(
      baseInput({
        hours: {
          buckets: [bucket({ hour: 9, focusSeconds: 3600 })],
          bestHour: 9,
          worstHour: 8,
        },
        distractions: {
          topSource: null,
          sessionsWithViolations: 3,
          avgTimeToFirstViolationSeconds: 900,
          topTargets: [],
          violations: 0,
        },
      }),
    );
    expect(insights.map((insight) => insight.code)).toEqual([
      'AVG_TIME_TO_FIRST_DISTRACTION',
      'BEST_HOUR',
      'WORST_HOUR',
    ]);
  });

  it('raises the trend only when the delta is at least five points', () => {
    const small = computeAnalyticsInsights(
      baseInput({ comparison: { productivityDeltaPoints: 4.9 } }),
    );
    expect(small.some((insight) => insight.code === 'PRODUCTIVITY_TREND_UP')).toBe(false);
    const large = computeAnalyticsInsights(
      baseInput({ comparison: { productivityDeltaPoints: 5 } }),
    );
    expect(large[0]?.code).toBe('PRODUCTIVITY_TREND_UP');
  });

  it('rounds the suggested focus length down to five minutes, minimum 15', () => {
    const insights = computeAnalyticsInsights(
      baseInput({
        distractions: {
          topSource: null,
          sessionsWithViolations: 3,
          avgTimeToFirstViolationSeconds: 720,
          topTargets: [],
          violations: 0,
        },
        avgFocusPhaseSeconds: 3000,
      }),
    );
    const shorter = insights.find((insight) => insight.code === 'SUGGEST_SHORTER_FOCUS');
    expect(shorter?.params.suggestedFocusMinutes).toBe(15);
  });

  it('suggests phone away and blocking a repeated domain', () => {
    const insights = computeAnalyticsInsights(
      baseInput({
        distractions: {
          topSource: { source: 'PHONE_IN_HAND', count: 2, seconds: 60 },
          sessionsWithViolations: 1,
          avgTimeToFirstViolationSeconds: 900,
          topTargets: [{ target: 'youtube.com', count: 3 }],
          violations: 3,
        },
      }),
    );
    expect(insights.map((insight) => insight.code)).toContain('SUGGEST_PHONE_AWAY');
    expect(insights.map((insight) => insight.code)).toContain('SUGGEST_BLOCK_SITE');
  });

  it('computes the median for estimate accuracy', () => {
    expect(median([1, 3, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});
