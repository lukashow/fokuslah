'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsComparison } from '@fokuslah/schemas';
import { Duration, formatPercent } from './format';

export function ComparisonCard({ comparison }: { comparison: AnalyticsComparison }) {
  const t = useTranslations('analytics.comparison');
  const productiveSign = comparison.productiveSecondsDelta >= 0 ? '+' : '';
  const points = comparison.productivityPointsDelta;
  const pointsSign = points !== null && points >= 0 ? '+' : '';

  return (
    <section aria-labelledby="comparison" className="flex flex-col gap-2">
      <h2 id="comparison" className="text-lg font-semibold text-ink dark:text-white">
        {t('title')}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-tile border border-black/10 dark:border-white/10 p-3">
          <p className="text-xs uppercase text-muted-foreground">{t('productiveDelta')}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-ink dark:text-white">
            {productiveSign}
            {comparison.productiveSecondsDelta < 0 ? '−' : ''}
            <Duration seconds={Math.abs(comparison.productiveSecondsDelta)} />
          </p>
        </div>
        <div className="rounded-tile border border-black/10 dark:border-white/10 p-3">
          <p className="text-xs uppercase text-muted-foreground">{t('productivityDelta')}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-ink dark:text-white">
            {points === null ? (
              t('notAvailable')
            ) : (
              <>
                {pointsSign}
                {points}
                {t('points')}
              </>
            )}
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {t('previous', {
          percent: formatPercent(comparison.previous.productivityPercent, t('notAvailable')),
          productiveMinutes: Math.round(comparison.previous.productiveSeconds / 60),
        })}
      </p>
    </section>
  );
}
