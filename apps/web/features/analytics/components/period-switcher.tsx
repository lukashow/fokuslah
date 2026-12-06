'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import type { AnalyticsViewPeriod } from '../periods';

interface PeriodSwitcherProps {
  view: AnalyticsViewPeriod;
  /** Inclusive local date range of the selected period. */
  from: string;
  to: string;
  periodLabel: string;
  onView: (view: AnalyticsViewPeriod) => void;
  onShift: (direction: -1 | 1) => void;
}

function rangeLabel(locale: string, view: AnalyticsViewPeriod, from: string, to: string): string {
  const date = (value: string) => new Date(`${value}T12:00:00Z`);
  const month = (value: string) =>
    new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(date(value));
  const day = (value: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'UTC' }).format(date(value));
  const year = (value: string) =>
    new Intl.DateTimeFormat(locale, { year: 'numeric', timeZone: 'UTC' }).format(date(value));
  const full = (value: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date(value));

  if (view === 'MONTH') {
    return new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date(from));
  }
  if (view === 'WEEK') {
    const sameMonth = from.slice(0, 7) === to.slice(0, 7);
    return sameMonth
      ? `${month(from)} ${day(from)} – ${day(to)}, ${year(to)}`
      : `${full(from)} – ${full(to)}`;
  }
  return full(from);
}

/** Day / Week / Month switcher with date navigation (features/analytics.md §3.2). */
export function PeriodSwitcher({
  view,
  from,
  to,
  periodLabel,
  onView,
  onShift,
}: PeriodSwitcherProps) {
  const t = useTranslations('analytics.period');
  const locale = useLocale();
  const views: AnalyticsViewPeriod[] = ['DAY', 'WEEK', 'MONTH'];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div
        role="group"
        aria-label={t('label')}
        className="flex rounded-control border border-black/5 bg-white/75 p-1 text-sm dark:border-white/10 dark:bg-white/5"
      >
        {views.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === view}
            className={cn(
              'rounded-control px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm',
              'aria-pressed:bg-ink aria-pressed:text-white',
            )}
            onClick={() => onView(option)}
          >
            {t(option)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="inline-flex items-center rounded-control border border-black/10 p-2 text-ink transition hover:bg-black/5 dark:border-white/10 dark:text-white dark:hover:bg-white/10"
          aria-label={t('previous')}
          onClick={() => onShift(-1)}
        >
          <Icon name="chevron-left" className="size-4" />
        </button>
        <span className="min-w-40 text-center text-sm font-medium text-ink dark:text-white">
          {rangeLabel(locale, view, from, to)}
        </span>
        <button
          type="button"
          className="inline-flex items-center rounded-control border border-black/10 p-2 text-ink transition hover:bg-black/5 dark:border-white/10 dark:text-white dark:hover:bg-white/10"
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
