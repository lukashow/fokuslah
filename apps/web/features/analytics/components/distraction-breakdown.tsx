'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsDistractions } from '@fokuslah/schemas';

function Bar({ value, max }: { value: number; max: number }) {
  const width = max <= 0 ? 0 : Math.max(4, Math.round((value / max) * 100));
  return (
    <span
      aria-hidden="true"
      className="block h-1.5 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10"
    >
      <span className="block h-full rounded-full bg-sky" style={{ width: `${width}%` }} />
    </span>
  );
}

export function DistractionBreakdown({ data }: { data: AnalyticsDistractions }) {
  const t = useTranslations('analytics.distractions');
  const empty = data.totalViolations === 0;
  const totalSeconds = data.bySource.reduce((sum, entry) => sum + entry.seconds, 0);
  const maxSourceSeconds = Math.max(...data.bySource.map((entry) => entry.seconds), 1);
  const maxCategoryCount = Math.max(...data.byCategory.map((entry) => entry.count), 1);
  const maxTargetCount = Math.max(...data.topTargets.map((entry) => entry.count), 1);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-ink dark:text-white">{t('title')}</h2>
          <p className="text-xs text-muted-foreground">{t('subtitle')}</p>
        </div>
        <p className="text-sm font-semibold tabular-nums text-ink dark:text-white">
          {t('count', { count: data.totalViolations })}
        </p>
      </div>
      {empty ? (
        <div className="flex flex-col gap-1 rounded-tile border border-sage bg-sage/30 p-4 dark:border-sage/40 dark:bg-sage/10">
          <p className="text-sm font-medium text-ink dark:text-white">{t('empty')}</p>
          <p className="text-xs text-muted-foreground">{t('emptyBody')}</p>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <div className="rounded-tile border border-black/10 p-3 dark:border-white/10">
              <dt className="text-[10px] uppercase text-muted-foreground">{t('totalTime')}</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-ink dark:text-white">
                {Math.round(totalSeconds / 60)}
                {t('minutesSuffix')}
              </dd>
            </div>
            <div className="rounded-tile border border-black/10 p-3 dark:border-white/10">
              <dt className="text-[10px] uppercase text-muted-foreground">{t('avgTimeToFirst')}</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-ink dark:text-white">
                {data.avgTimeToFirstViolationSeconds === null
                  ? t('notAvailable')
                  : t('seconds', { seconds: Math.round(data.avgTimeToFirstViolationSeconds) })}
              </dd>
            </div>
            <div className="rounded-tile border border-black/10 p-3 dark:border-white/10">
              <dt className="text-[10px] uppercase text-muted-foreground">{t('perFocusHour')}</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-ink dark:text-white">
                {data.violationsPerFocusHour.toFixed(1)}
              </dd>
            </div>
          </dl>

          <div className="grid gap-4 sm:grid-cols-2">
            <section aria-labelledby="by-source" className="flex flex-col gap-2">
              <h3 id="by-source" className="text-sm font-medium text-ink dark:text-white">
                {t('bySource')}
              </h3>
              <ul className="flex flex-col gap-2 text-sm">
                {data.bySource.map((entry) => (
                  <li key={entry.source} className="flex flex-col gap-1">
                    <div className="flex justify-between gap-2">
                      <span className="text-ink/80 dark:text-white/80">
                        {t(`sources.${entry.source}`)}
                      </span>
                      <span className="tabular-nums text-ink dark:text-white">
                        {t('count', { count: entry.count })} · {Math.round(entry.seconds / 60)}
                        {t('minutesSuffix')}
                      </span>
                    </div>
                    <Bar value={entry.seconds} max={maxSourceSeconds} />
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="by-category" className="flex flex-col gap-2">
              <h3 id="by-category" className="text-sm font-medium text-ink dark:text-white">
                {t('byCategory')}
              </h3>
              <ul className="flex flex-col gap-2 text-sm">
                {data.byCategory.map((entry) => (
                  <li key={entry.category} className="flex flex-col gap-1">
                    <div className="flex justify-between gap-2">
                      <span className="text-ink/80 dark:text-white/80">
                        {t(`categories.${entry.category}`)}
                      </span>
                      <span className="tabular-nums text-ink dark:text-white">
                        {t('count', { count: entry.count })}
                      </span>
                    </div>
                    <Bar value={entry.count} max={maxCategoryCount} />
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {data.topTargets.length > 0 ? (
            <section aria-labelledby="top-targets" className="flex flex-col gap-2">
              <h3 id="top-targets" className="text-sm font-medium text-ink dark:text-white">
                {t('topTargets')}
              </h3>
              <ul className="flex flex-col gap-2 text-sm">
                {data.topTargets.map((target) => (
                  <li key={target.target} className="flex flex-col gap-1">
                    <div className="flex justify-between gap-2">
                      <span className="truncate text-ink/80 dark:text-white/80">
                        {target.target}
                      </span>
                      <span className="shrink-0 tabular-nums text-ink dark:text-white">
                        {t('count', { count: target.count })}
                        {target.intercepts > 0
                          ? ` · ${t('intercepts', { count: target.intercepts })}`
                          : null}
                      </span>
                    </div>
                    <Bar value={target.count} max={maxTargetCount} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
