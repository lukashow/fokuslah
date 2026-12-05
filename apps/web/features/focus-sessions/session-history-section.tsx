'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import { Surface } from '@/components/design';
import { SkeletonRows } from '@/components/design/skeleton';
import { useFocusSessionHistoryQuery } from './hooks';
import { productivityFormat } from './productivity-format';

/** Compact focus history embedded in Analytics (merged History tab). */
export function SessionHistorySection() {
  const t = useTranslations('focus.history');
  const format = useFormatter();
  const [page, setPage] = useState(1);
  const history = useFocusSessionHistoryQuery(page, 6);
  const ended = (history.data?.items ?? []).filter((item) => item.status !== 'ACTIVE');
  const pagination = history.data?.page;

  return (
    <section id="history" className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-ink dark:text-white">{t('title')}</h2>
        <p className="text-xs text-muted-foreground">{t('body')}</p>
      </div>
      <Surface className="flex flex-col gap-4">
        {history.isLoading ? <SkeletonRows count={6} /> : null}
        {history.isError ? (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t('error')}
            </p>
            <button
              type="button"
              className="rounded-control border border-black/10 px-3 py-1.5 text-sm font-medium dark:border-white/15"
              onClick={() => void history.refetch()}
            >
              {t('retry')}
            </button>
          </div>
        ) : null}
        {history.isSuccess && ended.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted-foreground">{t('empty')}</p>
            <Link
              prefetch
              className="rounded-control bg-ink px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-ink"
              href={APP_ROUTES.FOCUS}
            >
              {t('start')}
            </Link>
          </div>
        ) : null}
        {ended.length > 0 ? (
          <ul className="flex flex-col divide-y divide-black/5 overflow-hidden rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/10">
            {ended.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink dark:text-white">
                    {item.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format.dateTime(new Date(item.startedAt), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>
                <span className="rounded bg-black/5 px-2 py-0.5 text-xs text-ink/80 dark:bg-white/10 dark:text-white/80">
                  {t(`status.${item.status}`)}
                </span>
                <span className="text-xs tabular-nums text-ink/80 dark:text-white/80">
                  {item.productivityPercent === null
                    ? t('notAvailable')
                    : t('productivity', {
                        percent: format.number(item.productivityPercent / 100, productivityFormat),
                      })}
                </span>
                <Link
                  prefetch
                  className="inline-flex items-center gap-1 text-sm text-ink underline dark:text-white"
                  href={APP_ROUTES.FOCUS_SESSION_SUMMARY(item.id)}
                  aria-label={t('openSummary', { name: item.name })}
                >
                  {t('summary')}
                  <Icon name="chevron-right" className="size-3" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {pagination && pagination.totalPages > 1 ? (
          <nav aria-label={t('pagination')} className="flex items-center justify-between">
            <button
              type="button"
              className="rounded-control border border-black/10 px-3 py-1 text-sm disabled:opacity-40 dark:border-white/15"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              {t('previous')}
            </button>
            <span className="text-xs text-muted-foreground">
              {t('page', { page: pagination.page, total: pagination.totalPages })}
            </span>
            <button
              type="button"
              className="rounded-control border border-black/10 px-3 py-1 text-sm disabled:opacity-40 dark:border-white/15"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              {t('next')}
            </button>
          </nav>
        ) : null}
      </Surface>
    </section>
  );
}
