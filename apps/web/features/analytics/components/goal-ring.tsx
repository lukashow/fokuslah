'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsOverview } from '@fokuslah/schemas';
import { Duration, formatPercent } from './format';

interface GoalRingProps {
  label: string;
  overview: AnalyticsOverview;
}

/** `GoalRing` (features/analytics.md §8): goal progress with the on-track badge. */
export function GoalRing({ label, overview }: GoalRingProps) {
  const t = useTranslations('dashboard.goals');
  const percent = overview.completionPercentCapped ?? 0;
  // BR-GOAL-01: the active session is counted for display only.
  const productiveSeconds = overview.productiveSeconds + (overview.live?.productiveSeconds ?? 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(100, Math.max(0, percent)) / 100);

  return (
    <div className="flex items-center gap-4 rounded-lg border border-slate-200 p-4">
      <svg viewBox="0 0 100 100" className="size-24 shrink-0" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="10"
          className="stroke-slate-100"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 50 50)"
          className={overview.onTrack === false ? 'stroke-amber-500' : 'stroke-emerald-600'}
        />
      </svg>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-medium text-slate-900">{label}</p>
        <p className="text-2xl font-semibold tabular-nums text-slate-900">
          {overview.targetMinutes === null
            ? t('noGoal')
            : formatPercent(overview.completionPercentCapped, t('notAvailable'))}
        </p>
        <p className="text-xs text-slate-600">
          {overview.targetMinutes === null
            ? t('noGoalHint')
            : t('progress', {
                productive: Math.round(productiveSeconds / 60),
                target: overview.targetMinutes,
              })}
        </p>
        {overview.onTrack === null ? null : (
          <span
            className={
              overview.onTrack
                ? 'w-fit rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700'
                : 'w-fit rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700'
            }
          >
            {overview.onTrack ? t('onTrack') : t('behind')}
          </span>
        )}
        <p className="text-xs text-slate-500">
          {t('focusLabel')} <Duration seconds={overview.focusSeconds} />
        </p>
      </div>
    </div>
  );
}
