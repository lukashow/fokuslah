'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { GOAL_TARGET_MINUTE_BOUNDS } from '@fokuslah/shared';
import { NumberInput } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { PillButton } from '@/components/design';
import { RANK_TONES, goalStrengthPercent, hoursLabel, rankForMinutes } from './types';

const DAILY_MIN = 15;
const DAILY_MAX = 960; // 16h
const DAILY_STEP = 15;

export function GoalsStep({
  dailyMinutes,
  weeklyMinutes,
  monthlyMinutes,
  customBreakdown,
  onDailyChange,
  onWeeklyChange,
  onMonthlyChange,
  onToggleCustom,
}: {
  dailyMinutes: number;
  weeklyMinutes: number;
  monthlyMinutes: number;
  customBreakdown: boolean;
  onDailyChange: (minutes: number) => void;
  onWeeklyChange: (minutes: number) => void;
  onMonthlyChange: (minutes: number) => void;
  onToggleCustom: () => void;
}) {
  const t = useTranslations('onboarding.goals');
  const reduced = useReducedMotion();
  const rank = rankForMinutes(dailyMinutes);

  return (
    <div className="flex flex-col gap-7">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {t('eyebrow')}
        </p>
        <h1 className="mt-2 text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {t('title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <div className="rounded-tile border border-black/10 p-5 dark:border-white/15">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="text-5xl font-semibold leading-none tracking-tight tabular-nums text-ink dark:text-white">
            {dailyMinutes}
            <span className="ml-2 text-sm font-medium text-muted-foreground">{t('perDay')}</span>
          </p>
          <p className="text-sm tabular-nums text-muted-foreground">
            {t('equivalent', { hours: hoursLabel(dailyMinutes) })}
          </p>
        </div>

        <label className="mt-5 flex flex-col gap-2">
          <span className="sr-only">{t('sliderLabel')}</span>
          <input
            type="range"
            min={DAILY_MIN}
            max={DAILY_MAX}
            step={DAILY_STEP}
            value={dailyMinutes}
            aria-label={t('sliderLabel')}
            aria-valuetext={t('sliderValue', { minutes: dailyMinutes })}
            onChange={(event) => onDailyChange(Number(event.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-black/10 accent-ink dark:bg-white/15 dark:accent-white"
          />
          <span className="flex justify-between text-[10px] font-medium tabular-nums text-muted-foreground">
            <span>15m</span>
            <span>2h</span>
            <span>4h</span>
            <span>6h</span>
          </span>
        </label>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">{t('rank.label')}</span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={rank}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 1.04 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                'inline-flex items-center gap-2 rounded-control px-3 py-1 text-xs font-semibold transition-colors',
                RANK_TONES[rank],
              )}
            >
              {t(`rank.${rank}.title`)}
              <span className="font-normal opacity-70">{t(`rank.${rank}.hint`)}</span>
            </motion.span>
          </AnimatePresence>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {t('strength', { percent: goalStrengthPercent(dailyMinutes) })}
        </p>
      </div>

      <div className="rounded-tile border border-black/10 dark:border-white/15">
        <div className="grid grid-cols-3 divide-x divide-black/10 dark:divide-white/10">
          <Summary label={t('summary.daily')} value={dailyMinutes} />
          <Summary label={t('summary.weekly')} value={weeklyMinutes} />
          <Summary label={t('summary.monthly')} value={monthlyMinutes} />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <PillButton
          variant="primary"
          size="sm"
          className="w-fit px-2 hover:bg-transparent"
          aria-expanded={customBreakdown}
          onClick={onToggleCustom}
        >
          {customBreakdown ? t('customize.hide') : t('customize.show')}
        </PillButton>
        <AnimatePresence initial={false}>
          {customBreakdown ? (
            <motion.div
              initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
              animate={reduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                  {t('customize.weekly')}
                  <NumberInput
                    min={GOAL_TARGET_MINUTE_BOUNDS.WEEKLY.min}
                    max={GOAL_TARGET_MINUTE_BOUNDS.WEEKLY.max}
                    step={15}
                    value={weeklyMinutes}
                    aria-label={t('customize.weekly')}
                    decrementLabel={t('customize.decrease')}
                    incrementLabel={t('customize.increase')}
                    onChange={(event) => onWeeklyChange(Number(event.target.value) || 0)}
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                  {t('customize.monthly')}
                  <NumberInput
                    min={GOAL_TARGET_MINUTE_BOUNDS.MONTHLY.min}
                    max={GOAL_TARGET_MINUTE_BOUNDS.MONTHLY.max}
                    step={30}
                    value={monthlyMinutes}
                    aria-label={t('customize.monthly')}
                    decrementLabel={t('customize.decrease')}
                    incrementLabel={t('customize.increase')}
                    onChange={(event) => onMonthlyChange(Number(event.target.value) || 0)}
                  />
                </label>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1 p-4 text-center">
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span
        className={cn('text-lg font-semibold tabular-nums text-ink dark:text-white')}
        aria-label={String(value)}
      >
        {value}
        <span className="ml-0.5 text-[10px] font-medium text-muted-foreground">m</span>
      </span>
    </div>
  );
}
