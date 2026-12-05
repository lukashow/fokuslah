'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import {
  Badge,
  PillButton,
  Skeleton,
  SkeletonRows,
  Surface,
  pillButtonClasses,
} from '@/components/design';
import { Rise } from '@/components/motion/dashboard-motion';
import { DashboardMotionRoot } from '@/components/motion/dashboard-motion-root';
import { CustomTimerDialog } from '@/features/focus-sessions/components/custom-timer-dialog';
import {
  useActiveFocusSessionQuery,
  useEndFocusSessionMutation,
  useFocusSessionHistoryQuery,
} from '@/features/focus-sessions/hooks';
import { usePreferencesQuery } from '@/features/users';
import { useAnalyticsOverviewQuery } from '../hooks';
import { GoalRing } from './goal-ring';
import { formatPercent } from './format';
import { TodayPlan } from './today-plan';
import { TodayHabits } from '@/features/habits';
import { HydrationSummary } from '@/features/hydration';

function localDateOf(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant));
}

export function DashboardView() {
  const t = useTranslations('dashboard');
  const [showCustomTimer, setShowCustomTimer] = useState(false);
  const daily = useAnalyticsOverviewQuery('DAILY');
  const weekly = useAnalyticsOverviewQuery('WEEKLY');
  const monthly = useAnalyticsOverviewQuery('MONTHLY');
  const active = useActiveFocusSessionQuery();
  const history = useFocusSessionHistoryQuery(1, 10);
  const preferences = usePreferencesQuery();

  const overviews = [
    { key: 'daily' as const, view: daily },
    { key: 'weekly' as const, view: weekly },
    { key: 'monthly' as const, view: monthly },
  ];
  const loading = overviews.some((entry) => entry.view.isLoading);
  const error = overviews.find((entry) => entry.view.isError);
  const ended = (history.data?.items ?? []).filter((item) => item.status !== 'ACTIVE');
  const timezone = preferences.data?.timezone;
  const today = timezone ? localDateOf(new Date().toISOString(), timezone) : null;
  const todaySessions =
    timezone && today
      ? ended.filter((item) => localDateOf(item.startedAt, timezone) === today)
      : ended.slice(0, 5);
  const last = ended[0];
  const dailyOverview = daily.data;
  const empty = dailyOverview !== undefined && dailyOverview.focusSeconds === 0;

  return (
    <DashboardMotionRoot>
      <div className="flex flex-col gap-5">
        <header className="mb-1 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
              {t('title')}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{t('body')}</p>
          </div>
          <div className="flex items-center gap-2 rounded-control border border-white/80 bg-white/90 px-4 py-2.5 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-[#1d1e24]/90">
            <Badge variant="lavender">{t('quickFocus.label')}</Badge>
            <Link
              href={APP_ROUTES.FOCUS}
              prefetch
              className="inline-flex items-center gap-2 text-sm font-medium text-ink dark:text-white"
            >
              <Icon name="player-play" className="size-4" />
              {t('quickFocus.action')}
            </Link>
          </div>
        </header>

        {active.data?.session ? <OngoingSessionBanner session={active.data.session} /> : null}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Focus sessions: three compact vertical cards in one row, stretching
            to match the goal progress card beside it. */}
          <Surface className="flex flex-col gap-4 lg:col-span-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-medium tracking-tight">{t('presets.title')}</h2>
                <p className="text-xs text-muted-foreground">{t('presets.subtitle')}</p>
              </div>
              <Link
                href={APP_ROUTES.FOCUS}
                prefetch
                aria-label={t('presets.open')}
                className="grid size-8 place-items-center rounded-control border border-black/10 text-ink transition hover:bg-black/5 dark:border-white/10 dark:text-white dark:hover:bg-white/10"
              >
                <Icon name="arrow-right" className="size-4" />
              </Link>
            </div>

            <div className="grid flex-1 grid-cols-3 gap-2">
              <Rise when={!loading}>
                <Link
                  href={APP_ROUTES.FOCUS}
                  prefetch
                  className="flex h-full flex-col gap-2 rounded-tile bg-lavender p-3 text-ink transition hover:brightness-[0.98]"
                >
                  <h3 className="text-center text-xs font-semibold">{t('presets.classicTitle')}</h3>
                  <p className="grid flex-1 place-items-center text-center text-2xl font-semibold tabular-nums">
                    {t('presets.classicRatio')}
                  </p>
                </Link>
              </Rise>

              <Rise when={!loading} delay={0.06}>
                <Link
                  href={APP_ROUTES.FOCUS}
                  className="flex h-full flex-col gap-2 rounded-tile bg-sky p-3 text-ink transition hover:brightness-[0.98]"
                >
                  <h3 className="text-center text-xs font-semibold">
                    {t('presets.extendedTitle')}
                  </h3>
                  <p className="grid flex-1 place-items-center text-center text-2xl font-semibold tabular-nums">
                    {t('presets.extendedRatio')}
                  </p>
                </Link>
              </Rise>

              <Rise when={!loading} delay={0.12}>
                <button
                  type="button"
                  onClick={() => setShowCustomTimer(true)}
                  className="flex h-full flex-col gap-2 rounded-tile border border-dashed border-black/15 p-3 text-ink transition hover:bg-black/5 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
                >
                  <h3 className="text-center text-xs font-semibold">{t('presets.customTitle')}</h3>
                  <p className="grid flex-1 place-items-center text-center">
                    <Icon name="plus" className="size-9" />
                  </p>
                </button>
              </Rise>
            </div>
          </Surface>

          {showCustomTimer ? (
            <CustomTimerDialog onDismiss={() => setShowCustomTimer(false)} />
          ) : null}

          {/* Goal progress: beside the focus sessions. */}
          <Surface className="lg:col-span-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-medium tracking-tight">{t('goals.title')}</h2>
                <p className="text-xs text-muted-foreground">{t('goals.subtitle')}</p>
              </div>
              <Link
                href={APP_ROUTES.ANALYTICS}
                className={pillButtonClasses({ variant: 'outline', size: 'sm' })}
              >
                <Icon name="chart-line" className="size-4" />
                {t('analyticsLink')}
              </Link>
            </div>
            {loading ? (
              <div role="status" aria-label={t('loading')} className="grid gap-3 sm:grid-cols-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 rounded-tile border border-black/5 bg-white/60 p-3 dark:border-white/10 dark:bg-white/5"
                  >
                    <Skeleton className="size-20 shrink-0 rounded-lg" />
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <Skeleton className="h-3 w-1/2" />
                      <Skeleton className="h-6 w-16" />
                      <Skeleton className="h-3 w-3/4" />
                      <Skeleton className="h-3 w-2/3" />
                    </div>
                  </div>
                ))}
                <span className="sr-only">{t('loading')}</span>
              </div>
            ) : null}
            {error ? (
              <div className="flex flex-col items-start gap-2">
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {t('error')}
                </p>
                <PillButton variant="outline" size="sm" onClick={() => void error.view.refetch()}>
                  {t('retry')}
                </PillButton>
              </div>
            ) : null}
            {!loading && !error ? (
              <div className="grid gap-3 sm:grid-cols-3">
                {overviews.map((entry, index) =>
                  entry.view.data ? (
                    <Rise key={entry.key} delay={index * 0.08}>
                      <GoalRing label={t(`goals.${entry.key}`)} overview={entry.view.data} />
                    </Rise>
                  ) : null,
                )}
              </div>
            ) : null}
          </Surface>

          {/* Second row: today's plan (spans 2 rows), then today's habits and
            hydration stacked (one row each), then last session (spans 2 rows). */}
          <div className="lg:col-span-5 lg:row-span-2">
            <TodayPlan />
          </div>

          {/* Habits gets the flexible space; hydration is nearly fixed-height, so
            it only takes the height its content needs. */}
          <div className="grid gap-5 max-lg:grid-rows-2 lg:col-span-4 lg:row-span-2 lg:grid-rows-[minmax(0,1fr)_auto]">
            <TodayHabits />

            <HydrationSummary />
          </div>

          <div className="lg:col-span-3 lg:row-span-2">
            <Surface variant="peach" className="flex h-full flex-col justify-between">
              <Rise when={!history.isLoading}>
                <div>
                  <h2 className="text-lg font-medium tracking-tight">{t('last.title')}</h2>
                  {last ? (
                    <>
                      <p className="mt-1 truncate text-sm font-semibold">{last.name}</p>
                      <p className="mt-1 text-xs text-ink/75">
                        {t('last.metrics', {
                          focusMinutes: Math.round(last.focusSeconds / 60),
                          productiveMinutes: Math.round(last.productiveSeconds / 60),
                          violations: last.violationCount,
                        })}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-sm text-ink/75">{t('last.empty')}</p>
                  )}
                </div>
              </Rise>
              <div className="mt-4 flex flex-wrap gap-2">
                {last ? (
                  <Link
                    href={APP_ROUTES.FOCUS_SESSION_SUMMARY(last.id)}
                    className={pillButtonClasses({ variant: 'primary', size: 'sm' })}
                  >
                    {t('last.open')}
                  </Link>
                ) : null}
                <Link
                  href={APP_ROUTES.FOCUS}
                  className={pillButtonClasses({
                    variant: 'outline',
                    size: 'sm',
                    // The peach card stays a light pastel in dark mode, so keep
                    // the outline button in ink tones instead of white.
                    className: 'dark:border-black/15 dark:text-ink dark:hover:bg-black/5',
                  })}
                >
                  <Icon name="player-play" className="size-4" />
                  {t('startFocus')}
                </Link>
              </div>
            </Surface>
          </div>

          {/* Today's sessions list, full width below the two-row band. */}
          <Surface className="lg:col-span-12">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-medium tracking-tight">{t('today.title')}</h2>
              <Badge variant="sky">{todaySessions.length}</Badge>
            </div>
            <div className="mt-3">
              {history.isLoading ? <SkeletonRows count={4} /> : null}
              {history.isError ? (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {t('error')}
                </p>
              ) : null}
              {history.isSuccess && todaySessions.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('today.empty')}</p>
              ) : null}
              {todaySessions.length > 0 ? (
                <ul className="flex flex-col gap-1">
                  {todaySessions.map((session, index) => (
                    <li key={session.id}>
                      <Rise when={!history.isLoading} delay={index * 0.06}>
                        <Link
                          href={APP_ROUTES.FOCUS_SESSION_SUMMARY(session.id)}
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 transition hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          <span className="min-w-0 truncate text-sm font-medium text-ink dark:text-white">
                            {session.name}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                            {formatPercent(session.productivityPercent, t('today.notAvailable'))}
                          </span>
                        </Link>
                      </Rise>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            {empty ? (
              <div className="mt-3 rounded-tile border border-dashed border-black/10 p-3 dark:border-white/15">
                <p className="text-xs text-muted-foreground">{t('empty')}</p>
                <Link
                  className="mt-2 inline-flex text-xs font-medium text-ink underline dark:text-white"
                  href={APP_ROUTES.FOCUS}
                >
                  {t('emptyCta')}
                </Link>
              </div>
            ) : null}
          </Surface>
        </div>
      </div>
    </DashboardMotionRoot>
  );
}

/**
 * Active-session reminder bar (FR-SES-02): the banner links to the live
 * session and carries an inline End action so a running session never
 * needs a detour through the session page.
 */
function OngoingSessionBanner({
  session,
}: {
  session: NonNullable<ReturnType<typeof useActiveFocusSessionQuery>['data']>['session'];
}) {
  const t = useTranslations('dashboard');
  const end = useEndFocusSessionMutation();

  if (!session) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-sage/70 bg-sage/70 p-4 text-ink shadow-md">
      <Link
        href={APP_ROUTES.FOCUS_SESSION(session.id)}
        className="flex min-w-0 items-center gap-2 text-sm font-medium transition hover:brightness-[0.98]"
      >
        <Icon name="player-play" className="size-4 shrink-0" />
        <span className="truncate">{t('activeSession', { name: session.name })}</span>
        <Icon name="chevron-right" className="size-4 shrink-0" />
      </Link>
      <button
        type="button"
        data-testid="ongoing-session-end"
        className="rounded-control border border-black/15 px-3.5 py-1.5 text-xs font-medium transition hover:bg-black/5 disabled:opacity-50"
        disabled={end.isPending}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          end.mutate({ id: session.id });
        }}
      >
        {end.isPending ? t('ending') : t('end')}
      </button>
    </div>
  );
}
