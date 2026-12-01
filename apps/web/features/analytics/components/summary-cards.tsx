'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsOverview } from '@fokuslah/schemas';
import { Duration, formatPercent } from './format';

const TONES = ['bg-lavender', 'bg-sky', 'bg-peach', 'bg-sage'] as const;

export function SummaryCards({ overview }: { overview: AnalyticsOverview }) {
  const t = useTranslations('analytics.summary');
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card tone={TONES[0]} label={t('productive')}>
        <Duration seconds={overview.productiveSeconds} />
      </Card>
      <Card tone={TONES[1]} label={t('focus')}>
        <Duration seconds={overview.focusSeconds} />
      </Card>
      <Card tone={TONES[2]} label={t('productivity')}>
        {formatPercent(overview.productivityPercent, t('notAvailable'))}
      </Card>
      <Card tone={TONES[3]} label={t('completion')}>
        {overview.targetMinutes === null
          ? t('noGoal')
          : formatPercent(overview.completionPercentCapped, t('notAvailable'))}
      </Card>
    </dl>
  );
}

function Card({
  label,
  tone,
  children,
}: {
  label: string;
  tone: (typeof TONES)[number];
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-tile p-5 text-ink ${tone}`}>
      <dt className="text-xs font-medium text-ink/70">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tabular-nums">{children}</dd>
    </div>
  );
}
