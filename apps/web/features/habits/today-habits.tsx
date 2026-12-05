'use client';

import { useTranslations } from 'next-intl';
import { APP_ROUTES, type Weekday } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import { Badge, PillButton, SkeletonRows, Surface, pillButtonClasses } from '@/components/design';
import { Rise } from '@/components/motion/dashboard-motion';
import { usePreferencesQuery } from '@/features/users';
import { useAddHabitCheckInMutation, useHabitsQuery, useRemoveHabitCheckInMutation } from './hooks';
import { currentWeekCount } from './progress';

function localDate(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** analytics dashboard: today's habits with `n / target` progress (FR-TLS-12/24). */
export function TodayHabits() {
  const t = useTranslations('dashboard.todayHabits');
  const preferences = usePreferencesQuery();
  const today = localDate(preferences.data?.timezone ?? 'UTC');
  const weekStartsOn: Weekday = preferences.data?.weekStartsOn ?? 'MONDAY';
  const habits = useHabitsQuery();
  const add = useAddHabitCheckInMutation();
  const remove = useRemoveHabitCheckInMutation();
  const active = (habits.data ?? []).filter((habit) => !habit.archivedAt);

  return (
    <Surface className="flex h-full flex-col gap-3" data-testid="dashboard-today-habits">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium tracking-tight">{t('title')}</h2>
        <Link
          href={APP_ROUTES.HABITS}
          prefetch
          className={pillButtonClasses({ variant: 'ghost', size: 'sm' })}
        >
          <Icon name="arrow-right" className="size-4" />
          {t('open')}
        </Link>
      </div>
      {habits.isLoading ? (
        <div role="status" aria-label={t('loading')}>
          <SkeletonRows count={3} />
          <span className="sr-only">{t('loading')}</span>
        </div>
      ) : null}
      {habits.isError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('error')}
        </p>
      ) : null}
      {habits.isSuccess && active.length === 0 ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
          <Link
            href={APP_ROUTES.HABITS}
            prefetch
            className={pillButtonClasses({ variant: 'outline', size: 'sm' })}
          >
            {t('create')}
          </Link>
        </div>
      ) : null}
      {active.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {active.map((habit, index) => {
            const met = habit.today.count >= habit.dailyTarget;
            const daysLeft =
              habit.frequency === 'WEEKLY' && habit.timesPerWeek
                ? Math.max(
                    0,
                    habit.timesPerWeek -
                      currentWeekCount(habit.recentCheckIns, today, weekStartsOn),
                  )
                : null;
            return (
              <li key={habit.id}>
                <Rise when={!habits.isLoading} delay={index * 0.06}>
                  <div className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-2">
                    <Icon name={habit.icon} className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink dark:text-white">
                      {habit.name}
                    </span>
                    {daysLeft !== null ? (
                      <Badge variant="sky">{t('daysLeft', { count: daysLeft })}</Badge>
                    ) : null}
                    <Badge variant={met ? 'sage' : 'lavender'}>
                      {habit.today.count}/{habit.dailyTarget}
                    </Badge>
                    <PillButton
                      size="sm"
                      variant={met ? 'outline' : 'primary'}
                      disabled={add.isPending || remove.isPending}
                      onClick={() =>
                        habit.today.count < habit.today.target
                          ? add.mutate({ id: habit.id })
                          : remove.mutate({ id: habit.id, localDate: today })
                      }
                      aria-label={
                        met ? t('uncheck', { name: habit.name }) : t('check', { name: habit.name })
                      }
                    >
                      <Icon name="check" className="size-3.5" />
                    </PillButton>
                  </div>
                </Rise>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Surface>
  );
}
