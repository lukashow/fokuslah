'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { PillButton, Surface } from '@/components/design';
import { useAddHabitCheckInMutation, useHabitsQuery } from '@/features/habits/hooks';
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

  // "I drank water" goes through the seeded water habit so habit progress and
  // the hydration total cannot disagree (FR-TLS-14/22). A deleted/archived
  // water habit falls back to a standalone manual log.
  const addGlass = () => {
    if (water) checkIn.mutate({ id: water.id });
    else manual.mutate(undefined);
  };

  return (
    <Surface className="flex flex-col gap-3" data-testid="dashboard-hydration">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium tracking-tight">{t('title')}</h2>
        <PillButton size="sm" onClick={addGlass} disabled={!habits.isSuccess || pending}>
          <Icon name="droplet" className="size-4" />
          {pending ? t('adding') : t('add')}
        </PillButton>
      </div>
      {summary.isLoading ? <p className="text-sm text-muted-foreground">{t('loading')}</p> : null}
      {summary.isError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('error')}
        </p>
      ) : null}
      {summary.isSuccess ? (
        <div className="flex flex-wrap items-end gap-3">
          <p className="text-2xl font-medium tabular-nums text-ink dark:text-white">
            {t('total', { total: summary.data.totalMl })}
          </p>
          <p className="pb-1 text-xs text-muted-foreground">
            {t('count', { count: summary.data.count })}
          </p>
        </div>
      ) : null}
      {summary.isSuccess && summary.data.count === 0 ? (
        <p className="text-sm text-muted-foreground">{t('empty')}</p>
      ) : null}
      {checkIn.isError || manual.isError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('addError')}
        </p>
      ) : null}
    </Surface>
  );
}
