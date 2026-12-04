'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { GOAL_TARGET_MINUTE_BOUNDS, type GoalPeriod } from '@fokuslah/shared';
import { Icon, NumberInput } from '@fokuslah/ui';
import { GoalRing, useAnalyticsOverviewQuery } from '@/features/analytics';
import { PillButton, Surface, PageSkeleton } from '@/components/design';
import { SettingsSection } from '@/components/layout/settings-section';
import type { Goals } from '@fokuslah/schemas';
import { useGoalsQuery, useReplaceGoalsMutation } from './hooks';

type Period = 'daily' | 'weekly' | 'monthly';

const PERIODS: Period[] = ['daily', 'weekly', 'monthly'];

/** The minute bounds per period (limits.ts / feature-rules §13). */
const BOUNDS: Record<Period, { min: number; max: number }> = {
  daily: GOAL_TARGET_MINUTE_BOUNDS.DAILY,
  weekly: GOAL_TARGET_MINUTE_BOUNDS.WEEKLY,
  monthly: GOAL_TARGET_MINUTE_BOUNDS.MONTHLY,
};

const RING_PERIODS: GoalPeriod[] = ['DAILY', 'WEEKLY', 'MONTHLY'];

/** Local editable copy of the goals document; null means "not tracked". */
type Draft = Record<Period, number | null>;

function toDraft(goals: Goals): Draft {
  return { daily: goals.daily, weekly: goals.weekly, monthly: goals.monthly };
}

/**
 * FR-USR-06: the goals settings form. `PUT /users/me/goals` replaces all
 * three targets, so the draft is a full document; `null` deletes one period
 * (empty input = not tracked).
 */
export function GoalsForm() {
  const t = useTranslations('settings.goals');
  const goals = useGoalsQuery();
  const replace = useReplaceGoalsMutation();
  const [draft, setDraft] = useState<Draft | null>(null);

  // Seed the local draft once the server document arrives (and after a
  // successful save, so the inputs follow the stored truth).
  useEffect(() => {
    if (goals.data) setDraft(toDraft(goals.data));
  }, [goals.data]);

  if (goals.isLoading || !draft) {
    return <PageSkeleton label={t('loading')} />;
  }
  if (goals.isError || !goals.data) {
    return <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>;
  }

  const setValue = (period: Period, raw: string) => {
    // Empty input clears the target; otherwise the min/max attributes and
    // the server clamp the value.
    const value = raw.trim() === '' ? null : Number(raw);
    setDraft({ ...draft, [period]: Number.isFinite(value) ? value : null });
  };

  const dailyInvalid =
    draft.daily !== null && (draft.daily < BOUNDS.daily.min || draft.daily > BOUNDS.daily.max);

  const save = () => {
    if (dailyInvalid) return;
    replace.mutate(draft);
  };

  return (
    <SettingsSection title={t('title')} description={t('body')}>
      <Surface className="flex flex-col gap-4">
        <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
          {t('targetTitle')}
        </h2>
        <p className="text-xs text-muted-foreground">{t('targetBody')}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {PERIODS.map((period) => (
            <div
              key={period}
              className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <span>{t(`${period}.label`)}</span>
              <NumberInput
                min={BOUNDS[period].min}
                max={BOUNDS[period].max}
                step={5}
                value={draft[period] ?? ''}
                placeholder={String(BOUNDS[period].min)}
                aria-label={t(`${period}.label`)}
                aria-describedby={`${period}-hint`}
                decrementLabel={t(`${period}.decrease`)}
                incrementLabel={t(`${period}.increase`)}
                disabled={replace.isPending}
                onChange={(event) => setValue(period, event.target.value)}
              />
              <span id={`${period}-hint`} className="text-[11px] font-normal">
                {t(`${period}.hint`)}
              </span>
              {period === 'daily' && draft.daily === null ? (
                <span className="text-[11px] font-normal text-red-600 dark:text-red-400">
                  <Icon name="info-circle" className="mr-1 inline size-3" aria-hidden="true" />
                  {t('daily.required')}
                </span>
              ) : null}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <PillButton onClick={save} disabled={replace.isPending || dailyInvalid}>
            {replace.isPending ? t('saving') : t('save')}
          </PillButton>
          {replace.isSuccess && !replace.isPending ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon name="circle-check" className="size-3.5" aria-hidden="true" />
              {t('saved')}
            </p>
          ) : null}
          {replace.isError ? (
            <p className="text-xs text-red-600 dark:text-red-400" role="alert">
              {t('error')}
            </p>
          ) : null}
        </div>
      </Surface>

      <Surface className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
            {t('progressTitle')}
          </h2>
          <p className="text-xs text-muted-foreground">{t('progressBody')}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {RING_PERIODS.map((period) => (
            <ProgressRing key={period} period={period} label={t(`${period.toLowerCase()}.label`)} />
          ))}
        </div>
      </Surface>
    </SettingsSection>
  );
}

/** Goal progress ring for one period, reusing the dashboard GoalRing. */
function ProgressRing({ period, label }: { period: GoalPeriod; label: string }) {
  const overview = useAnalyticsOverviewQuery(period);
  if (overview.isError || !overview.data) return null;
  return <GoalRing label={label} overview={overview.data} />;
}
