'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsOverview } from '@fokuslah/schemas';
import { Badge } from '@/components/design';
import { Duration, formatPercent } from './format';

const TONES = ['bg-lavender', 'bg-sky', 'bg-peach', 'bg-sage'] as const;

export function SummaryCards({ overview }: { overview: AnalyticsOverview }) {
  const t = useTranslations('analytics.summary');
  const productiveShare =
    overview.focusSeconds === 0
      ? null
      : Math.round((overview.productiveSeconds / overview.focusSeconds) * 100);
  const unproductiveSeconds = Math.max(0, overview.focusSeconds - overview.productiveSeconds);
  const monitored = Math.round(overview.monitoredShare * 100);

  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card
        tone={TONES[0]}
        label={t('productive')}
        detail={
          productiveShare === null ? t('notAvailable') : t('ofFocus', { percent: productiveShare })
        }
      >
        <Duration seconds={overview.productiveSeconds} />
      </Card>
      <Card
        tone={TONES[1]}
        label={t('focus')}
        detail={t('unproductive', { duration: `${Math.round(unproductiveSeconds / 60)}m` })}
      >
        <Duration seconds={overview.focusSeconds} />
      </Card>
      <Card
        tone={TONES[2]}
        label={t('productivity')}
        detail={t('monitored', { percent: monitored })}
        progress={overview.productivityPercent}
      >
        {formatPercent(overview.productivityPercent, t('notAvailable'))}
      </Card>
      <Card
        tone={TONES[3]}
        label={t('completion')}
        detail={
          overview.targetMinutes === null
            ? t('noGoal')
            : t('target', { minutes: overview.targetMinutes })
        }
        progress={overview.completionPercentCapped}
      >
        {overview.targetMinutes === null
          ? t('noGoal')
          : formatPercent(overview.completionPercentCapped, t('notAvailable'))}
      </Card>
      <div className="col-span-full flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {overview.live ? <Badge variant="sage">{t('live')}</Badge> : null}
        {overview.onTrack === null ? null : overview.onTrack ? (
          <Badge variant="sage">{t('onTrack')}</Badge>
        ) : (
          <Badge variant="peach">{t('behind')}</Badge>
        )}
        <span>{t('detailHint', { percent: monitored })}</span>
      </div>
    </dl>
  );
}

function Card({
  label,
  tone,
  detail,
  progress,
  children,
}: {
  label: string;
  tone: (typeof TONES)[number];
  detail: string;
  progress?: number | null;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-tile p-5 text-ink ${tone}`}>
      <dt className="text-xs font-medium text-ink/70">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tabular-nums">{children}</dd>
      {progress === undefined || progress === null ? null : (
        <span
          aria-hidden="true"
          className="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-ink/10"
        >
          <span
            className="block h-full rounded-full bg-ink/70"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </span>
      )}
      <p className="mt-2 text-[11px] font-medium text-ink/70">{detail}</p>
    </div>
  );
}
