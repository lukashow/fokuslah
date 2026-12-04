'use client';

import { useTranslations } from 'next-intl';
import { APP_ROUTES, HYDRATION_WATER_DAILY_TARGET, HYDRATION_DEFAULT_AMOUNT_ML } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { Link } from '@/i18n/navigation';
import { Surface, Skeleton } from '@/components/design';
import { useAddHabitCheckInMutation, useHabitsQuery } from '@/features/habits';
import { usePreferencesQuery } from '@/features/users';
import { useCreateHydrationLogMutation, useHydrationSummaryQuery } from './hooks';

function localDate(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** FR-TLS-14: dashboard water total and count for today. */
export function HydrationSummary() {
  const t = useTranslations('dashboard.hydration');
  const preferences = usePreferencesQuery();
  const today = localDate(preferences.data?.timezone ?? 'UTC');
  const summary = useHydrationSummaryQuery(today);
  const habits = useHabitsQuery();
  const checkIn = useAddHabitCheckInMutation();
  const manual = useCreateHydrationLogMutation();
  const water = (habits.data ?? []).find(
    (habit) => !habit.archivedAt && habit.hydrationAmountMl !== null,
  );
  const pending = checkIn.isPending || manual.isPending;

  // Target comes from the water habit (target × amount per glass) so the card
  // agrees with habit progress; the shared constant is the fallback (FR-TLS-14).
  const targetMl =
    water !== undefined
      ? water.dailyTarget * (water.hydrationAmountMl ?? HYDRATION_DEFAULT_AMOUNT_ML)
      : HYDRATION_WATER_DAILY_TARGET * HYDRATION_DEFAULT_AMOUNT_ML;
  const totalMl = summary.data?.totalMl ?? 0;
  const ratio = Math.min(1, Math.max(0, targetMl > 0 ? totalMl / targetMl : 0));

  // "I drank water" goes through the seeded water habit so habit progress and
  // the hydration total cannot disagree (FR-TLS-14/22). A deleted/archived
  // water habit falls back to a standalone manual log.
  const addGlass = () => {
    if (water) checkIn.mutate({ id: water.id });
    else manual.mutate(undefined);
  };

  return (
    <Surface
      variant="sky"
      className={cn(
        'relative flex h-full flex-col gap-3 overflow-hidden',
        // Dark theme follows the bento dark cards: a deep blue vertical
        // gradient with a white inset ring, not the light pastel.
        'dark:bg-[linear-gradient(180deg,#1D2A3C_0%,#141B26_100%)] dark:text-white',
        'dark:ring-1 dark:ring-inset dark:ring-white/10',
      )}
      data-testid="dashboard-hydration"
    >
      {/* Blue fill that rises with today's total against the target. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 bg-water transition-[height] duration-500 dark:bg-[#3E6D9E]/80"
        style={{ height: `${Math.round(ratio * 100)}%` }}
      />

      <div className="relative flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium tracking-tight">{t('title')}</h2>
        <div className="flex items-center gap-2">
          <Link
            href={APP_ROUTES.HABITS}
            aria-label={t('editTarget')}
            title={t('editTarget')}
            className="grid size-8 place-items-center rounded-control border border-black/10 bg-white/70 text-ink transition hover:bg-white dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
          >
            <Icon name="pencil" className="size-4" />
          </Link>
          <button
            type="button"
            onClick={addGlass}
            disabled={!habits.isSuccess || pending}
            aria-label={t('addGlass')}
            title={pending ? t('adding') : t('addGlass')}
            className="grid size-8 place-items-center rounded-control bg-sky-600 text-white shadow-sm transition hover:bg-sky-700 disabled:opacity-50"
          >
            <Icon name={pending ? 'refresh' : 'plus'} className="size-4" />
          </button>
        </div>
      </div>

      <div className="relative mt-auto">
        {summary.isLoading ? (
          <div role="status" aria-label={t('loading')} className="flex flex-wrap items-end gap-2">
            <Skeleton className="h-8 w-28 bg-white/30 dark:bg-white/15" />
            <Skeleton className="h-4 w-40 bg-white/25 dark:bg-white/10" />
            <span className="sr-only">{t('loading')}</span>
          </div>
        ) : null}
        {summary.isError ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t('error')}
          </p>
        ) : null}
        {summary.isSuccess ? (
          <div className="flex flex-wrap items-end gap-2">
            <p className="text-2xl font-medium tabular-nums text-ink dark:text-white">
              {t('total', { total: totalMl })}
            </p>
            <p className="text-xs text-ink/75 dark:text-white/70">
              {t('goal', { target: targetMl })} · {t('count', { count: summary.data.count })}
            </p>
          </div>
        ) : null}
        {summary.isSuccess && summary.data.count === 0 ? (
          <p className="mt-1 text-sm text-ink/75 dark:text-white/70">{t('empty')}</p>
        ) : null}
        {checkIn.isError || manual.isError ? (
          <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">
            {t('addError')}
          </p>
        ) : null}
      </div>
    </Surface>
  );
}
