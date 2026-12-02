'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { PillButton, Surface } from '@/components/design';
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
  const create = useCreateHydrationLogMutation();

  return (
    <Surface className="flex flex-col gap-3" data-testid="dashboard-hydration">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium tracking-tight">{t('title')}</h2>
        <PillButton size="sm" onClick={() => create.mutate(undefined)} disabled={create.isPending}>
          <Icon name="droplet" className="size-4" />
          {create.isPending ? t('adding') : t('add')}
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
      {create.isError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('addError')}
        </p>
      ) : null}
    </Surface>
  );
}
