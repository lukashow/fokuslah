'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import { Skeleton, SkeletonRows } from '@/components/design/skeleton';
import { DashboardZones, SkeletonHandoff, Zone } from '@/components/motion/dashboard-motion';
import { useFocusSessionHistoryQuery } from './hooks';
import { productivityFormat } from './productivity-format';

export function FocusHistoryView() {
  const t = useTranslations('focus.history');
  const format = useFormatter();
  const [page, setPage] = useState(1);
  const history = useFocusSessionHistoryQuery(page, 20);
  const ended = (history.data?.items ?? []).filter((item) => item.status !== 'ACTIVE');
  const pagination = history.data?.page;

  return (
    <SkeletonHandoff
      loading={history.isLoading}
      skeleton={
        <div className="flex w-full max-w-3xl flex-col gap-6">
          <header className="flex flex-col gap-1">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </header>
          <SkeletonRows count={6} />
        </div>
      }
    >
      <DashboardZones className="flex w-full max-w-3xl flex-col gap-6">
        <Zone>
          <header className="flex flex-col gap-1">
            <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
              {t('title')}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">{t('body')}</p>
          </header>
        </Zone>
        <Zone>
          {history.isError ? (
            <div className="flex flex-col items-start gap-3">
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {t('error')}
              </p>
              <button
                type="button"
                className="rounded-control border border-black/10 dark:border-white/15 px-4 py-2 text-sm font-medium"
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
                className="rounded-control bg-ink px-4 py-2 text-sm font-medium text-white"
                href={APP_ROUTES.FOCUS}
              >
                {t('start')}
              </Link>
            </div>
          ) : null}

          {ended.length > 0 ? (
            <ul className="flex flex-col divide-y divide-black/5 overflow-hidden rounded-card border border-black/10 bg-white/90 dark:divide-white/10 dark:border-white/10 dark:bg-[#1d1e24]/90">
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
                  <span className="rounded bg-black/5 dark:bg-white/10 px-2 py-0.5 text-xs text-ink/80 dark:text-white/80">
                    {t(`status.${item.status}`)}
                  </span>
                  <span className="text-xs tabular-nums text-ink/80 dark:text-white/80">
                    {item.productivityPercent === null
                      ? t('notAvailable')
                      : t('productivity', {
                          percent: format.number(
                            item.productivityPercent / 100,
                            productivityFormat,
                          ),
                        })}
                  </span>
                  <Link
                    prefetch
                    className="inline-flex items-center gap-1 text-sm text-ink dark:text-white underline"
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
                className="rounded-control border border-black/10 dark:border-white/15 px-3 py-1 text-sm disabled:opacity-40"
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
                className="rounded-control border border-black/10 dark:border-white/15 px-3 py-1 text-sm disabled:opacity-40"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                {t('next')}
              </button>
            </nav>
          ) : null}
        </Zone>
      </DashboardZones>
    </SkeletonHandoff>
  );
}
