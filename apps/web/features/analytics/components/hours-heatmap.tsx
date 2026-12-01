'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsHours } from '@fokuslah/schemas';

/** FR-ANL-05 24-bucket heatmap with a visually hidden table fallback. */
export function HoursHeatmap({ hours }: { hours: AnalyticsHours }) {
  const t = useTranslations('analytics.hours');
  // FR-ANL-05: the heatmap reflects monitored productivity, not raw focus time.
  const level = (percent: number | null) => {
    if (percent === null) return 'bg-slate-100';
    if (percent < 50) return 'bg-amber-200';
    if (percent < 75) return 'bg-emerald-200';
    if (percent < 90) return 'bg-emerald-400';
    return 'bg-emerald-600';
  };

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-slate-900">{t('title')}</h2>
      <div className="grid grid-cols-12 gap-1" aria-hidden="true">
        {hours.buckets.map((bucket) => (
          <div
            key={bucket.hour}
            className={`flex h-12 flex-col items-center justify-center rounded text-[10px] ${level(bucket.productivityPercent)}`}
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
            <span className="font-medium">{String(bucket.hour).padStart(2, '0')}</span>
            <span>{Math.round(bucket.focusSeconds / 60)}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
        <span>
          {t('best')}{' '}
          {hours.bestHour === null ? t('none') : String(hours.bestHour).padStart(2, '0')}
        </span>
        <span>
          {t('worst')}{' '}
          {hours.worstHour === null ? t('none') : String(hours.worstHour).padStart(2, '0')}
        </span>
      </div>
      <table className="sr-only">
        <caption>{t('tableCaption')}</caption>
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
