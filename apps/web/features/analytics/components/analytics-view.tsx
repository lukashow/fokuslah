'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import {
  useAnalyticsComparisonQuery,
  useAnalyticsDistractionsQuery,
  useAnalyticsHoursQuery,
  useAnalyticsInsightsQuery,
  useAnalyticsOverviewQuery,
  useAnalyticsTrendsQuery,
} from '../hooks';
import { usePreferencesQuery } from '@/features/users';
import { rangeFor, shiftAnchor, todayIn, type AnalyticsViewPeriod } from '../periods';
import { PeriodSwitcher } from './period-switcher';
import { SummaryCards } from './summary-cards';
import { TrendChart } from './trend-chart';
import { HoursHeatmap } from './hours-heatmap';
import { DistractionBreakdown } from './distraction-breakdown';
import { ComparisonCard } from './comparison-card';
import { InsightList } from './insight-list';

export function AnalyticsView() {
  const t = useTranslations('analytics');
  const preferences = usePreferencesQuery();
  const timezone = preferences.data?.timezone ?? 'UTC';
  const weekStartsOn = preferences.data?.weekStartsOn ?? 'MONDAY';
  const [view, setView] = useState<AnalyticsViewPeriod>('DAY');
  const [anchor, setAnchor] = useState(() => todayIn(timezone));
  const navigated = useRef(false);
  const range = useMemo(() => rangeFor(view, anchor, weekStartsOn), [view, anchor, weekStartsOn]);
  const date = anchor;

  // Re-anchor on "today" once the profile arrives, unless the user navigated.
  useEffect(() => {
    if (preferences.data && !navigated.current) setAnchor(todayIn(preferences.data.timezone));
  }, [preferences.data]);

  const overview = useAnalyticsOverviewQuery(range.goalPeriod, date);
  const trends = useAnalyticsTrendsQuery(range.from, range.to, range.granularity);
  const hours = useAnalyticsHoursQuery(range.from, range.to);
  const distractions = useAnalyticsDistractionsQuery(range.from, range.to);
  const comparison = useAnalyticsComparisonQuery(range.goalPeriod, date);
  const insights = useAnalyticsInsightsQuery(range.from, range.to);

  const loading =
    overview.isLoading || trends.isLoading || hours.isLoading || distractions.isLoading;
  const failed = overview.isError || trends.isError || hours.isError;
  const empty =
    !loading && !failed && overview.data !== undefined && overview.data.focusSeconds === 0;

  const retry = () => {
    void overview.refetch();
    void trends.refetch();
    void hours.refetch();
    void distractions.refetch();
    void comparison.refetch();
    void insights.refetch();
  };

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-slate-900">{t('title')}</h1>
        <p className="text-sm text-slate-600">{t('body')}</p>
      </header>

      <PeriodSwitcher
        view={view}
        anchor={anchor}
        periodLabel={t(`period.range.${view}`)}
        onView={setView}
        onShift={(direction) => {
          navigated.current = true;
          setAnchor((current) => shiftAnchor(view, current, direction));
        }}
      />

      {loading ? (
        <div role="status" aria-label={t('loading')} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-20 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
          <div className="h-56 animate-pulse rounded-lg bg-slate-100" />
          <span className="sr-only">{t('loading')}</span>
        </div>
      ) : null}
      {failed ? (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-sm text-red-700">
            {t('error')}
          </p>
          <button type="button" className="rounded-md border px-3 py-1.5 text-sm" onClick={retry}>
            {t('retry')}
          </button>
        </div>
      ) : null}

      {empty ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-slate-300 p-5">
          <p className="text-sm text-slate-700">{t('empty')}</p>
          <Link
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            href={APP_ROUTES.FOCUS}
          >
            <Icon name="player-play" className="size-4" />
            {t('emptyCta')}
          </Link>
        </div>
      ) : null}

      {!loading && !failed && !empty && overview.data ? (
        <div className="flex flex-col gap-8">
          <SummaryCards overview={overview.data} />
          {trends.data ? <TrendChart trend={trends.data} /> : null}
          {hours.data ? <HoursHeatmap hours={hours.data} /> : null}
          {distractions.data ? <DistractionBreakdown data={distractions.data} /> : null}
          {comparison.data ? <ComparisonCard comparison={comparison.data} /> : null}
          {insights.data ? <InsightList insights={insights.data} /> : null}
        </div>
      ) : null}
    </div>
  );
}
