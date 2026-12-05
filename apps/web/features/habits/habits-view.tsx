'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { addLocalDateDays, type Weekday } from '@fokuslah/shared';
import type { HabitWithStats } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge, PillButton, Surface, Skeleton } from '@/components/design';
import { DashboardZones, SkeletonHandoff, Zone } from '@/components/motion/dashboard-motion';
import { usePreferencesQuery } from '@/features/users';
import { HabitForm } from './habit-form';
import { HabitHeatmap } from './habit-heatmap';
import { currentWeekCount } from './progress';
import {
  useAddHabitCheckInMutation,
  useDeleteHabitMutation,
  useHabitsQuery,
  useRemoveHabitCheckInMutation,
  useUpdateHabitMutation,
} from './hooks';

function localDate(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function NotificationPermissionButton() {
  const t = useTranslations('habits.notifications');
  const [permission, setPermission] = useState<NotificationPermission>('default');
  useEffect(() => {
    if (typeof Notification !== 'undefined') setPermission(Notification.permission);
  }, []);
  if (typeof Notification === 'undefined' || permission !== 'default') return null;
  return (
    <PillButton
      size="sm"
      variant="outline"
      onClick={() => {
        void Notification.requestPermission()
          .then(setPermission)
          .catch(() => setPermission('denied'));
      }}
    >
      <Icon name="bell" className="size-4" />
      {t('enable')}
    </PillButton>
  );
}

function HabitCard({
  habit,
  today,
  weekStartsOn,
  onEdit,
}: {
  habit: HabitWithStats;
  today: string;
  weekStartsOn: Weekday;
  onEdit: (habit: HabitWithStats) => void;
}) {
  const t = useTranslations('habits');
  const addCheckIn = useAddHabitCheckInMutation();
  const removeCheckIn = useRemoveHabitCheckInMutation();
  const update = useUpdateHabitMutation();
  const remove = useDeleteHabitMutation();
  const [showHeatmap, setShowHeatmap] = useState(false);
  const counts = new Map(habit.recentCheckIns.map((day) => [day.localDate, day.count]));
  const lastSeven = Array.from({ length: 7 }, (_, index) => addLocalDateDays(today, index - 6));

  const toggleToday = () => {
    // FR-TLS-11: append occurrences until the target is met, then remove the
    // latest one so a count-based habit can still be undone.
    if (habit.today.count < habit.today.target) {
      addCheckIn.mutate({ id: habit.id });
    } else {
      removeCheckIn.mutate({ id: habit.id, localDate: today });
    }
  };

  const daysLeft =
    habit.frequency === 'WEEKLY' && habit.timesPerWeek
      ? Math.max(
          0,
          habit.timesPerWeek - currentWeekCount(habit.recentCheckIns, today, weekStartsOn),
        )
      : null;

  return (
    <Surface className="flex flex-col gap-3" data-testid={`habit-${habit.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-lavender text-ink">
            <Icon name={habit.icon} className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-medium text-ink dark:text-white">
              {habit.name}
            </h2>
            <p className="text-xs text-muted-foreground">
              {habit.frequency === 'DAILY'
                ? t('summary.daily', { target: habit.dailyTarget })
                : habit.frequency === 'WEEKLY'
                  ? t('summary.weekly', { target: habit.timesPerWeek ?? 1 })
                  : t('summary.monthly', { target: habit.timesPerMonth ?? 1 })}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="sage">
            <Icon name="flame" className="mr-1 size-3" />
            {t('streak', { count: habit.currentStreak })}
          </Badge>
          {daysLeft !== null ? (
            <Badge variant="sky">{t('daysLeft', { count: daysLeft })}</Badge>
          ) : null}
          {habit.archivedAt ? <Badge>{t('archived')}</Badge> : null}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <ol className="flex gap-1.5" aria-label={t('lastSeven')}>
          {lastSeven.map((date) => {
            const count = counts.get(date) ?? 0;
            const met = count >= habit.dailyTarget;
            return (
              <li key={date}>
                <span
                  title={t('day', { date, count })}
                  className={cn(
                    'grid size-7 place-items-center rounded-full text-[10px] font-medium',
                    met
                      ? 'bg-emerald-500 text-white'
                      : count > 0
                        ? 'bg-emerald-200 text-emerald-900'
                        : 'bg-black/5 text-muted-foreground dark:bg-white/10',
                  )}
                >
                  {count > 0 ? count : ''}
                </span>
              </li>
            );
          })}
        </ol>
        <span className="text-xs tabular-nums text-muted-foreground">
          {t('todayProgress', { count: habit.today.count, target: habit.today.target })}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!habit.archivedAt ? (
          <PillButton
            size="sm"
            variant={habit.today.met ? 'outline' : 'primary'}
            onClick={toggleToday}
            disabled={addCheckIn.isPending || removeCheckIn.isPending}
            data-testid={`habit-checkin-${habit.id}`}
          >
            <Icon name="check" className="size-4" />
            {habit.today.met ? t('checked') : t('checkIn')}
          </PillButton>
        ) : null}
        <PillButton size="sm" variant="ghost" onClick={() => setShowHeatmap((value) => !value)}>
          <Icon name="calendar" className="size-4" />
          {showHeatmap ? t('hideHeatmap') : t('showHeatmap')}
        </PillButton>
        <PillButton size="sm" variant="ghost" onClick={() => onEdit(habit)}>
          <Icon name={habit.icon} className="size-4" aria-hidden="true" />
          {t('edit')}
        </PillButton>
        {habit.archivedAt ? (
          <button
            type="button"
            className="text-xs font-medium underline-offset-2 hover:underline"
            onClick={() => update.mutate({ id: habit.id, patch: { archived: false } })}
          >
            {t('restore')}
          </button>
        ) : (
          <button
            type="button"
            className="text-xs font-medium underline-offset-2 hover:underline"
            onClick={() => update.mutate({ id: habit.id, patch: { archived: true } })}
          >
            {t('archive')}
          </button>
        )}
        <button
          type="button"
          className="text-xs font-medium text-red-600 underline-offset-2 hover:underline dark:text-red-400"
          onClick={() => {
            if (window.confirm(t('deleteConfirm', { name: habit.name }))) {
              remove.mutate(habit.id);
            }
          }}
        >
          {t('delete')}
        </button>
      </div>

      {showHeatmap ? (
        <HabitHeatmap habitId={habit.id} target={habit.dailyTarget} today={today} />
      ) : null}
    </Surface>
  );
}

export function HabitsView() {
  const t = useTranslations('habits');
  const preferences = usePreferencesQuery();
  const timezone = preferences.data?.timezone ?? 'UTC';
  const today = localDate(timezone);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [editing, setEditing] = useState<HabitWithStats | null>(null);
  const [creating, setCreating] = useState(false);
  const habits = useHabitsQuery(includeArchived);

  return (
    <SkeletonHandoff
      loading={habits.isLoading}
      skeleton={
        <div className="flex flex-col gap-5">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-9 w-56" />
              <Skeleton className="h-4 w-72 max-w-full" />
            </div>
          </header>
          <div className="grid gap-3 xl:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex flex-col gap-3 rounded-card p-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="size-8" />
                  <Skeleton className="h-5 w-32" />
                </div>
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-16 w-full" />
              </div>
            ))}
            <span className="sr-only">{t('loading')}</span>
          </div>
        </div>
      }
    >
      <DashboardZones className="flex flex-col gap-5">
        <Zone>
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
                {t('title')}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">{t('body')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <NotificationPermissionButton />
              <PillButton onClick={() => setCreating((value) => !value)}>
                <Icon name="target" className="size-4" />
                {t('newHabit')}
              </PillButton>
            </div>
          </header>
        </Zone>
        <Zone>
          {creating ? (
            <HabitForm
              onClose={() => setCreating(false)}
              onSaved={() => {
                setCreating(false);
              }}
            />
          ) : null}
          {editing ? (
            <HabitForm
              habit={editing}
              onClose={() => setEditing(null)}
              onSaved={() => setEditing(null)}
            />
          ) : null}

          {(habits.data ?? []).some((habit) => !habit.archivedAt) ? (
            <Surface data-testid="habits-overview" className="flex flex-col gap-3">
              <h2 className="text-lg font-medium tracking-tight">{t('overview.title')}</h2>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {(habits.data ?? [])
                  .filter((habit) => !habit.archivedAt)
                  .map((habit) => (
                    <li
                      key={habit.id}
                      className="flex items-center gap-2 rounded-lg bg-black/[0.03] px-3 py-2 dark:bg-white/5"
                    >
                      <Icon name={habit.icon} className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {habit.name}
                      </span>
                      <Badge variant="sage">{t('streak', { count: habit.currentStreak })}</Badge>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {habit.today.count}/{habit.today.target}
                      </span>
                    </li>
                  ))}
              </ul>
            </Surface>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {t('activeCount', {
                count: habits.data?.filter((habit) => !habit.archivedAt).length ?? 0,
              })}
            </p>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(event) => setIncludeArchived(event.target.checked)}
              />
              {t('includeArchived')}
            </label>
          </div>

          {habits.isError ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t('error')}
              <button
                type="button"
                className="ml-2 underline"
                onClick={() => void habits.refetch()}
              >
                {t('retry')}
              </button>
            </p>
          ) : null}
          {habits.isSuccess && habits.data.length === 0 ? (
            <Surface className="text-sm text-muted-foreground">{t('empty')}</Surface>
          ) : null}
          <div className="grid gap-3 xl:grid-cols-2">
            {(habits.data ?? []).map((habit) => (
              <HabitCard
                key={habit.id}
                habit={habit}
                today={today}
                weekStartsOn={preferences.data?.weekStartsOn ?? 'MONDAY'}
                onEdit={(value) => {
                  setCreating(false);
                  setEditing(value);
                }}
              />
            ))}
          </div>
        </Zone>
      </DashboardZones>
    </SkeletonHandoff>
  );
}
