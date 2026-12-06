'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsHours } from '@fokuslah/schemas';

/** FR-ANL-05 24-bucket heatmap with a visually hidden table fallback. */
export function HoursHeatmap({ hours }: { hours: AnalyticsHours }) {
  const t = useTranslations('analytics.hours');
  const totalFocusMinutes = Math.round(
    hours.buckets.reduce((sum, bucket) => sum + bucket.focusSeconds, 0) / 60,
  );
  const level = (percent: number | null) => {
    if (percent === null) return 'bg-black/5 text-muted-foreground dark:bg-white/10';
    if (percent < 50) return 'bg-peach text-ink';
    if (percent < 75) return 'bg-sky text-ink';
    if (percent < 90) return 'bg-sage text-ink';
    return 'bg-ink text-white';
  };
  const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
  const best = hours.buckets.find((bucket) => bucket.hour === hours.bestHour);
  const worst = hours.buckets.find((bucket) => bucket.hour === hours.worstHour);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight text-ink dark:text-white">
            {t('title')}
          </h2>
          <p className="text-xs leading-snug text-muted-foreground">
            {t('monitoredNote', { percent: Math.round(hours.monitoredShare * 100) })}
          </p>
        </div>
        <p className="shrink-0 text-sm font-medium tabular-nums text-ink dark:text-white">
          {t('totalFocus', { minutes: totalFocusMinutes })}
        </p>
      </div>
      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-12" aria-hidden="true">
        {hours.buckets.map((bucket) => (
          <div
            key={bucket.hour}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-lg px-1 py-1.5 text-[10px] leading-none ${level(
              bucket.productivityPercent,
            )}`}
            title={
              bucket.productivityPercent === null
                ? t('tooltipNoData', { hour: bucket.hour })
                : t('tooltip', {
                    hour: bucket.hour,
                    minutes: Math.round(bucket.focusSeconds / 60),
                    percent: bucket.productivityPercent,
                  })
            }
          >
            <span className="font-semibold tabular-nums">
              {String(bucket.hour).padStart(2, '0')}
            </span>
            <span className="tabular-nums opacity-80">{Math.round(bucket.focusSeconds / 60)}m</span>
            <span className="tabular-nums text-[9px] opacity-70">
              {bucket.productivityPercent === null
                ? '—'
                : `${Math.round(bucket.productivityPercent)}%`}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-peach" /> &lt;50%
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-sky" /> 50–74%
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-sage" /> 75–89%
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-ink dark:bg-white" /> 90%+
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-tile border border-black/10 p-3 dark:border-white/10">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{t('best')}</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink dark:text-white">
            {best ? `${hourLabel(best.hour)} · ${Math.round(best.focusSeconds / 60)}m` : t('none')}
          </p>
        </div>
        <div className="rounded-tile border border-black/10 p-3 dark:border-white/10">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{t('worst')}</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink dark:text-white">
            {worst
              ? `${hourLabel(worst.hour)} · ${Math.round(worst.focusSeconds / 60)}m`
              : t('none')}
          </p>
        </div>
      </div>
      <table className="sr-only" aria-label={t('tableCaption')}>
        <thead>
          <tr>
            <th scope="col">{t('hour')}</th>
            <th scope="col">{t('focus')}</th>
            <th scope="col">{t('productive')}</th>
            <th scope="col">{t('productivity')}</th>
          </tr>
        </thead>
        <tbody>
          {hours.buckets.map((bucket) => (
            <tr key={bucket.hour}>
              <td>{bucket.hour}</td>
              <td>{Math.round(bucket.focusSeconds / 60)}</td>
              <td>{Math.round(bucket.productiveSeconds / 60)}</td>
              <td>{bucket.productivityPercent ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
