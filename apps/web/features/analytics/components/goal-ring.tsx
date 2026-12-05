'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { AnalyticsOverview } from '@fokuslah/schemas';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge } from '@/components/design';
import { Duration, formatPercent } from './format';

interface GoalRingProps {
  label: string;
  overview: AnalyticsOverview;
}

/** `GoalRing` (features/analytics.md §8): goal progress with the on-track badge. */
export function GoalRing({ label, overview }: GoalRingProps) {
  const t = useTranslations('dashboard.goals');
  const percent = Math.min(100, Math.max(0, overview.completionPercentCapped ?? 0));
  // BR-GOAL-01: the active session is counted for display only.
  const productiveSeconds = overview.productiveSeconds + (overview.live?.productiveSeconds ?? 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  // Radial fill-in: the arc starts empty and sweeps to its value once the
  // zone has revealed it. Duration/ease follow the dashboard motion profile
  // (0.22s, crisp utilitarian curve); reduced-motion users get it instantly.
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setFilled(true));
    return () => window.cancelAnimationFrame(id);
  }, []);
  const offset = circumference * (1 - (filled ? percent : 0) / 100);

  return (
    <div className="flex items-center gap-3 rounded-tile border border-black/5 bg-white/60 p-3 dark:border-white/10 dark:bg-white/5">
      <svg viewBox="0 0 100 100" className="size-20 shrink-0" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="10"
          className="stroke-black/5 dark:stroke-white/10"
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
          className={cn(
            'motion-safe:transition-[stroke-dashoffset] motion-safe:duration-[220ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]',
            overview.onTrack === false
              ? 'stroke-[#e0a800]'
              : overview.onTrack === true
                ? 'stroke-emerald-600 dark:stroke-emerald-400'
                : 'stroke-ink dark:stroke-white',
          )}
        />
      </svg>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-xs font-medium text-ink dark:text-white">{label}</p>
        <p className="text-xl font-semibold tabular-nums text-ink dark:text-white">
          {overview.targetMinutes === null
            ? t('noGoal')
            : formatPercent(overview.completionPercentCapped, t('notAvailable'))}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {overview.targetMinutes === null
            ? t('noGoalHint')
            : t('progress', {
                productive: Math.round(productiveSeconds / 60),
                target: overview.targetMinutes,
              })}
        </p>
        {overview.onTrack === null ? null : (
          <Badge variant={overview.onTrack ? 'sage' : 'peach'} className="mt-1 w-fit">
            {overview.onTrack ? t('onTrack') : t('behind')}
          </Badge>
        )}
        <p className="text-[11px] text-muted-foreground">
          {t('focusLabel')} <Duration seconds={overview.focusSeconds} />
        </p>
      </div>
    </div>
  );
}
