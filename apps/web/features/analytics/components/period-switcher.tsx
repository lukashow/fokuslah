'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import type { AnalyticsViewPeriod } from '../periods';

interface PeriodSwitcherProps {
  view: AnalyticsViewPeriod;
  /** User-local date (`YYYY-MM-DD`), independent of the browser timezone. */
  anchor: string;
  periodLabel: string;
  onView: (view: AnalyticsViewPeriod) => void;
  onShift: (direction: -1 | 1) => void;
}

/** Day / Week / Month switcher with date navigation (features/analytics.md §3.2). */
export function PeriodSwitcher({
  view,
  anchor,
  periodLabel,
  onView,
  onShift,
}: PeriodSwitcherProps) {
  const t = useTranslations('analytics.period');
  const locale = useLocale();
  const views: AnalyticsViewPeriod[] = ['DAY', 'WEEK', 'MONTH'];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label={t('label')} className="flex rounded-md border p-1 text-sm">
        {views.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === view}
            className="rounded px-3 py-1.5 aria-pressed:bg-slate-900 aria-pressed:text-white"
            onClick={() => onView(option)}
          >
            {t(option)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="inline-flex items-center rounded-md border p-2"
          aria-label={t('previous')}
          onClick={() => onShift(-1)}
        >
          <Icon name="chevron-left" className="size-4" />
        </button>
        <span className="min-w-40 text-center text-sm font-medium text-slate-900">
          {new Intl.DateTimeFormat(locale, {
            dateStyle: 'medium',
            timeZone: 'UTC',
          }).format(new Date(`${anchor}T12:00:00Z`))}
        </span>
        <button
          type="button"
          className="inline-flex items-center rounded-md border p-2"
          aria-label={t('next')}
          onClick={() => onShift(1)}
        >
          <Icon name="chevron-right" className="size-4" />
        </button>
      </div>
      <p className="sr-only">{periodLabel}</p>
    </div>
  );
}
