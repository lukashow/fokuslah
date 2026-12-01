'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsOverview } from '@fokuslah/schemas';
import { Duration, formatPercent } from './format';

export function SummaryCards({ overview }: { overview: AnalyticsOverview }) {
  const t = useTranslations('analytics.summary');
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Card label={t('productive')}>
        <Duration seconds={overview.productiveSeconds} />
      </Card>
      <Card label={t('focus')}>
        <Duration seconds={overview.focusSeconds} />
      </Card>
      <Card label={t('productivity')}>
        {formatPercent(overview.productivityPercent, t('notAvailable'))}
      </Card>
      <Card label={t('completion')}>
        {overview.targetMinutes === null
          ? t('noGoal')
          : formatPercent(overview.completionPercentCapped, t('notAvailable'))}
      </Card>
    </dl>
  );
}

function Card({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{children}</dd>
    </div>
  );
}
