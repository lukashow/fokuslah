'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import { PillButton, Surface, Skeleton } from '@/components/design';
import { DashboardZones, SkeletonHandoff, Zone } from '@/components/motion/dashboard-motion';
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
import { HighlightsCard } from './highlights-card';
import { InsightList } from './insight-list';
import { SessionHistorySection } from '@/features/focus-sessions/session-history-section';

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
    <SkeletonHandoff
      loading={loading}
      skeleton={
        <div className="flex flex-col gap-8">
          <header className="flex flex-col gap-1">
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-4 w-88 max-w-full" />
          </header>
          <Skeleton className="h-10 w-72 rounded-control" />
          <div className="flex flex-col gap-3">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-28" />
              ))}
            </div>
            <Skeleton className="h-56" />
            <span className="sr-only">{t('loading')}</span>
          </div>
        </div>
      }
    >
      <DashboardZones className="flex flex-col gap-8">
        <Zone>
          <header className="flex flex-col gap-1">
            <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
              {t('title')}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">{t('body')}</p>
          </header>
        </Zone>
        <Zone>
          <PeriodSwitcher
            view={view}
            from={range.from}
            to={range.to}
            periodLabel={t(`period.range.${view}`)}
            onView={setView}
            onShift={(direction) => {
              navigated.current = true;
              setAnchor((current) => shiftAnchor(view, current, direction));
            }}
          />
        </Zone>
        <Zone>
          {failed ? (
            <div className="flex flex-col items-start gap-2">
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {t('error')}
              </p>
              <PillButton variant="outline" size="sm" onClick={retry}>
                {t('retry')}
              </PillButton>
            </div>
          ) : null}

          {empty ? (
            <div className="flex flex-col items-start gap-3 rounded-card border border-dashed border-black/15 p-5 dark:border-white/15">
              <p className="text-sm text-muted-foreground">{t('empty')}</p>
              <Link
                prefetch
                className="inline-flex items-center gap-2 rounded-control bg-ink px-4 py-2 text-sm font-medium text-white"
                href={APP_ROUTES.FOCUS}
              >
                <Icon name="player-play" className="size-4" />
                {t('emptyCta')}
              </Link>
            </div>
          ) : null}

          {!loading && !failed && !empty && overview.data ? (
            <div className="flex flex-col gap-5">
              <SummaryCards overview={overview.data} />
              <Surface>{trends.data ? <TrendChart trend={trends.data} /> : null}</Surface>
              <Surface>{hours.data ? <HoursHeatmap hours={hours.data} /> : null}</Surface>
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <Surface>
                  {distractions.data ? <DistractionBreakdown data={distractions.data} /> : null}
                </Surface>
                <div className="flex flex-col gap-5">
                  <Surface>
                    {comparison.data ? <ComparisonCard comparison={comparison.data} /> : null}
                  </Surface>
                  {trends.data && hours.data && distractions.data && comparison.data ? (
                    <Surface>
                      <HighlightsCard
                        overview={overview.data}
                        trend={trends.data}
                        hours={hours.data}
                        distractions={distractions.data}
                        comparison={comparison.data}
                      />
                    </Surface>
                  ) : null}
                  <Surface>
                    {insights.data ? <InsightList insights={insights.data} /> : null}
                  </Surface>
                </div>
              </div>
            </div>
          ) : null}
        </Zone>
        <Zone>
          <SessionHistorySection />
        </Zone>
      </DashboardZones>
    </SkeletonHandoff>
  );
}
