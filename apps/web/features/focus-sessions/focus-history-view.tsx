'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import { useFocusSessionHistoryQuery } from './hooks';

export function FocusHistoryView() {
  const t = useTranslations('focus.history');
  const format = useFormatter();
  const [page, setPage] = useState(1);
  const history = useFocusSessionHistoryQuery(page, 20);
  const ended = (history.data?.items ?? []).filter((item) => item.status !== 'ACTIVE');
  const pagination = history.data?.page;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-slate-900">{t('title')}</h1>
        <p className="text-sm text-slate-600">{t('body')}</p>
      </header>

      {history.isLoading ? <p className="text-sm text-slate-600">{t('loading')}</p> : null}
      {history.isError ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-sm text-red-700">
            {t('error')}
          </p>
          <button
            type="button"
            className="rounded-md border px-4 py-2 text-sm font-medium"
            onClick={() => void history.refetch()}
          >
            {t('retry')}
          </button>
        </div>
      ) : null}
      {history.isSuccess && ended.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-slate-600">{t('empty')}</p>
          <Link
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            href={APP_ROUTES.FOCUS}
          >
            {t('start')}
          </Link>
        </div>
      ) : null}

      {ended.length > 0 ? (
        <ul className="flex flex-col divide-y rounded-md border border-slate-200">
          {ended.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                <p className="text-xs text-slate-500">
                  {format.dateTime(new Date(item.startedAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </p>
              </div>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                {t(`status.${item.status}`)}
              </span>
              <span className="text-xs tabular-nums text-slate-700">
                {item.productivityPercent === null
                  ? t('notAvailable')
                  : t('productivity', { percent: Math.round(item.productivityPercent) })}
              </span>
              <Link
                className="inline-flex items-center gap-1 text-sm text-slate-900 underline"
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
            className="rounded-md border px-3 py-1 text-sm disabled:opacity-40"
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            {t('previous')}
          </button>
          <span className="text-xs text-slate-600">
            {t('page', { page: pagination.page, total: pagination.totalPages })}
          </span>
          <button
            type="button"
            className="rounded-md border px-3 py-1 text-sm disabled:opacity-40"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            {t('next')}
          </button>
        </nav>
      ) : null}
    </div>
  );
}
