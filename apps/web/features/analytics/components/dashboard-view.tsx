'use client';

import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import {
  useActiveFocusSessionQuery,
  useFocusSessionHistoryQuery,
} from '@/features/focus-sessions/hooks';
import { usePreferencesQuery } from '@/features/users';
import { useAnalyticsOverviewQuery } from '../hooks';
import { GoalRing } from './goal-ring';
import { formatPercent } from './format';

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
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-slate-900">{t('title')}</h1>
        <p className="text-sm text-slate-600">{t('body')}</p>
      </header>

      {active.data?.session ? (
        <Link
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4"
          href={APP_ROUTES.FOCUS_SESSION(active.data.session.id)}
        >
          <span className="flex items-center gap-2 text-sm font-medium text-emerald-900">
            <Icon name="player-play" className="size-4" />
            {t('activeSession', { name: active.data.session.name })}
          </span>
          <Icon name="chevron-right" className="size-4 text-emerald-900" />
        </Link>
      ) : null}

      <section aria-labelledby="goals" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="goals" className="text-lg font-semibold text-slate-900">
            {t('goals.title')}
          </h2>
          <Link
            className="inline-flex items-center gap-1 text-sm text-slate-900 underline"
            href={APP_ROUTES.ANALYTICS}
          >
            <Icon name="chart-line" className="size-4" />
            {t('analyticsLink')}
          </Link>
        </div>
        {loading ? (
          <div role="status" aria-label={t('loading')} className="grid gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="h-24 animate-pulse rounded-lg bg-slate-100" />
            ))}
            <span className="sr-only">{t('loading')}</span>
          </div>
        ) : null}
        {error ? (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-sm text-red-700">
              {t('error')}
            </p>
            <button
              type="button"
              className="rounded-md border px-3 py-1.5 text-sm"
              onClick={() => void error.view.refetch()}
            >
              {t('retry')}
            </button>
          </div>
        ) : null}
        {!loading && !error ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {overviews.map((entry) =>
              entry.view.data ? (
                <GoalRing
                  key={entry.key}
                  label={t(`goals.${entry.key}`)}
                  overview={entry.view.data}
                />
              ) : null,
            )}
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap gap-3">
        <Link
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          href={APP_ROUTES.FOCUS}
        >
          <Icon name="player-play" className="size-4" />
          {t('startFocus')}
        </Link>
      </div>

      {empty ? (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-slate-300 p-4">
          <p className="text-sm text-slate-700">{t('empty')}</p>
          <Link className="text-sm text-slate-900 underline" href={APP_ROUTES.FOCUS}>
            {t('emptyCta')}
          </Link>
        </div>
      ) : null}

      <section aria-labelledby="today-sessions" className="flex flex-col gap-2">
        <h2 id="today-sessions" className="text-lg font-semibold text-slate-900">
          {t('today.title')}
        </h2>
        {history.isLoading ? <p className="text-sm text-slate-600">{t('loading')}</p> : null}
        {history.isError ? (
          <p role="alert" className="text-sm text-red-700">
            {t('error')}
          </p>
        ) : null}
        {history.isSuccess && todaySessions.length === 0 ? (
          <p className="text-sm text-slate-600">{t('today.empty')}</p>
        ) : null}
        {todaySessions.length > 0 ? (
          <ul className="flex flex-col divide-y rounded-lg border border-slate-200">
            {todaySessions.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                  {session.name}
                </span>
                <span className="text-xs tabular-nums text-slate-600">
                  {formatPercent(session.productivityPercent, t('today.notAvailable'))}
                </span>
                <Link
                  className="text-sm text-slate-900 underline"
                  href={APP_ROUTES.FOCUS_SESSION_SUMMARY(session.id)}
                >
                  {t('today.summary')}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {last ? (
        <section aria-labelledby="last-session" className="flex flex-col gap-2">
          <h2 id="last-session" className="text-lg font-semibold text-slate-900">
            {t('last.title')}
          </h2>
          <div className="rounded-lg border border-slate-200 p-4 text-sm">
            <p className="font-medium text-slate-900">{last.name}</p>
            <p className="mt-1 text-slate-600">
              {t('last.metrics', {
                focusMinutes: Math.round(last.focusSeconds / 60),
                productiveMinutes: Math.round(last.productiveSeconds / 60),
                violations: last.violationCount,
              })}
            </p>
            <Link
              className="mt-2 inline-block text-slate-900 underline"
              href={APP_ROUTES.FOCUS_SESSION_SUMMARY(last.id)}
            >
              {t('last.open')}
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
