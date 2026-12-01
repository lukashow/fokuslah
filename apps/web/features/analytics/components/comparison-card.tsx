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
      <h2 id="comparison" className="text-lg font-semibold text-slate-900">
        {t('title')}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 p-3">
          <p className="text-xs uppercase text-slate-500">{t('productiveDelta')}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
            {productiveSign}
            {comparison.productiveSecondsDelta < 0 ? '−' : ''}
            <Duration seconds={Math.abs(comparison.productiveSecondsDelta)} />
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 p-3">
          <p className="text-xs uppercase text-slate-500">{t('productivityDelta')}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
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
      <p className="text-xs text-slate-600">
        {t('previous', {
          percent: formatPercent(comparison.previous.productivityPercent, t('notAvailable')),
          productiveMinutes: Math.round(comparison.previous.productiveSeconds / 60),
        })}
      </p>
    </section>
  );
}
