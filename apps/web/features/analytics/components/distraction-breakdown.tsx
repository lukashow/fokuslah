'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsDistractions } from '@fokuslah/schemas';

export function DistractionBreakdown({ data }: { data: AnalyticsDistractions }) {
  const t = useTranslations('analytics.distractions');
  const empty = data.totalViolations === 0;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-ink dark:text-white">{t('title')}</h2>
      {empty ? (
        <p className="text-sm text-muted-foreground">{t('empty')}</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <section aria-labelledby="by-source" className="flex flex-col gap-2">
            <h3 id="by-source" className="text-sm font-medium text-ink dark:text-white">
              {t('bySource')}
            </h3>
            <ul className="flex flex-col gap-1 text-sm">
              {data.bySource.map((entry) => (
                <li key={entry.source} className="flex justify-between gap-2">
                  <span className="text-ink/80 dark:text-white/80">
                    {t(`sources.${entry.source}`)}
                  </span>
                  <span className="tabular-nums text-ink dark:text-white">
                    {t('count', { count: entry.count })} · {Math.round(entry.seconds / 60)}
                    {t('minutesSuffix')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="by-category" className="flex flex-col gap-2">
            <h3 id="by-category" className="text-sm font-medium text-ink dark:text-white">
              {t('byCategory')}
            </h3>
            <ul className="flex flex-col gap-1 text-sm">
              {data.byCategory.map((entry) => (
                <li key={entry.category} className="flex justify-between gap-2">
                  <span className="text-ink/80 dark:text-white/80">
                    {t(`categories.${entry.category}`)}
                  </span>
                  <span className="tabular-nums text-ink dark:text-white">
                    {t('count', { count: entry.count })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      {data.topTargets.length > 0 ? (
        <section aria-labelledby="top-targets" className="flex flex-col gap-2">
          <h3 id="top-targets" className="text-sm font-medium text-ink dark:text-white">
            {t('topTargets')}
          </h3>
          <ul className="flex flex-col gap-1 text-sm">
            {data.topTargets.map((target) => (
              <li key={target.target} className="flex justify-between gap-2">
                <span className="truncate text-ink/80 dark:text-white/80">{target.target}</span>
                <span className="tabular-nums text-ink dark:text-white">
                  {t('count', { count: target.count })}
                  {target.intercepts > 0
                    ? ` · ${t('intercepts', { count: target.intercepts })}`
                    : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-tile border border-black/10 dark:border-white/10 p-3">
          <dt className="text-xs uppercase text-muted-foreground">{t('avgTimeToFirst')}</dt>
          <dd className="mt-1 tabular-nums text-ink dark:text-white">
            {data.avgTimeToFirstViolationSeconds === null
              ? t('notAvailable')
              : t('seconds', { seconds: Math.round(data.avgTimeToFirstViolationSeconds) })}
          </dd>
        </div>
        <div className="rounded-tile border border-black/10 dark:border-white/10 p-3">
          <dt className="text-xs uppercase text-muted-foreground">{t('perFocusHour')}</dt>
          <dd className="mt-1 tabular-nums text-ink dark:text-white">
            {data.violationsPerFocusHour.toFixed(1)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
