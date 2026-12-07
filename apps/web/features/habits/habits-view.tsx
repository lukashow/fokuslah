'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  HABIT_ACTIVE_MAX,
  HABIT_ICON_NAMES,
  addLocalDateDays,
  type HabitIconName,
  type Weekday,
} from '@fokuslah/shared';
import type { CreateHabitInput, HabitPlanItem, HabitWithStats } from '@fokuslah/schemas';
import { Icon, Input } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge, PillButton, Surface, Skeleton } from '@/components/design';
import {
  DashboardZones,
  ModalOverlay,
  ModalPanel,
  SkeletonHandoff,
  Zone,
} from '@/components/motion/dashboard-motion';
import { usePreferencesQuery } from '@/features/users';
import { HabitForm } from './habit-form';
import { HabitHeatmap } from './habit-heatmap';
import { currentWeekCount } from './progress';
import {
  useAddHabitCheckInMutation,
  useCreateHabitMutation,
  useDeleteHabitMutation,
  useHabitPlanMutation,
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

function planItemToDraft(item: HabitPlanItem): CreateHabitInput {
  const icon = HABIT_ICON_NAMES.includes(item.icon as HabitIconName)
    ? (item.icon as HabitIconName)
    : 'target';
  const daily = item.frequency === 'DAILY';
  const reminderTimes = daily ? item.reminderTimes : [];
  return {
    name: item.name,
    description: item.description,
    icon,
    frequency: item.frequency,
    dailyTarget: item.dailyTarget,
    ...(item.frequency === 'WEEKLY' ? { timesPerWeek: item.timesPerWeek ?? 1 } : {}),
    ...(item.frequency === 'MONTHLY' ? { timesPerMonth: item.timesPerMonth ?? 1 } : {}),
    scheduleMode: 'TIME_OF_DAY',
    reminderTimes,
    remindersEnabled: daily && reminderTimes.length > 0 ? item.remindersEnabled : false,
  };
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
  showStreakWall,
  onEdit,
}: {
  habit: HabitWithStats;
  today: string;
  weekStartsOn: Weekday;
  showStreakWall: boolean;
  onEdit: (habit: HabitWithStats) => void;
}) {
  const t = useTranslations('habits');
  const addCheckIn = useAddHabitCheckInMutation();
  const removeCheckIn = useRemoveHabitCheckInMutation();
  const update = useUpdateHabitMutation();
  const remove = useDeleteHabitMutation();
  const [confirmRevert, setConfirmRevert] = useState(false);
  const counts = new Map(habit.recentCheckIns.map((day) => [day.localDate, day.count]));
  const lastSeven = Array.from({ length: 7 }, (_, index) => addLocalDateDays(today, index - 6));
  const isWater = habit.hydrationAmountMl !== null;
  const amount = habit.hydrationAmountMl ?? 0;
  const ratio = habit.today.target > 0 ? habit.today.count / habit.today.target : 0;
  const met = habit.today.met;
  const oneTime = habit.today.target === 1;
  const revert = () =>
    removeCheckIn.mutate(
      { id: habit.id, localDate: today },
      { onSuccess: () => setConfirmRevert(false) },
    );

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
    <Surface
      variant={isWater ? 'sky' : 'glass'}
      className={cn(
        'relative flex flex-col gap-3 overflow-hidden',
        isWater &&
          'dark:bg-[linear-gradient(180deg,#1D2A3C_0%,#141B26_100%)] dark:text-white dark:ring-1 dark:ring-inset dark:ring-white/10',
      )}
      data-testid={`habit-${habit.id}`}
    >
      {isWater ? (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 bg-water transition-[height] duration-500 dark:bg-[#3E6D9E]/80"
          style={{ height: `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%` }}
        />
      ) : null}
      <div className="relative z-10 flex flex-col gap-3">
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
              const dayMet = count >= habit.dailyTarget;
              return (
                <li key={date}>
                  <span
                    title={t('day', { date, count })}
                    className={cn(
                      'grid size-7 place-items-center rounded-full text-[10px] font-medium',
                      dayMet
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
            {isWater
              ? t('waterProgress', {
                  total: habit.today.count * amount,
                  target: habit.today.target * amount,
                })
              : t('todayProgress', { count: habit.today.count, target: habit.today.target })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!habit.archivedAt ? (
            oneTime && met ? (
              <button
                type="button"
                onClick={() => setConfirmRevert(true)}
                disabled={removeCheckIn.isPending}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 disabled:opacity-50 dark:text-emerald-400"
                data-testid={`habit-checkin-${habit.id}`}
              >
                <Icon name="circle-check" className="size-4" />
                {t('checked')}
              </button>
            ) : (
              <PillButton
                size="sm"
                variant={met ? 'outline' : 'primary'}
                onClick={toggleToday}
                disabled={addCheckIn.isPending || removeCheckIn.isPending}
                aria-label={t('checkIn')}
                data-testid={`habit-checkin-${habit.id}`}
              >
                <Icon name="check" className="size-4" />
                {habit.today.target > 1
                  ? `${habit.today.count}/${habit.today.target}`
                  : t('checkIn')}
              </PillButton>
            )
          ) : null}

          <div className="ml-auto flex items-center gap-1">
            <PillButton
              size="sm"
              variant="ghost"
              aria-label={t('edit')}
              title={t('edit')}
              onClick={() => onEdit(habit)}
            >
              <Icon name="pencil" className="size-4" />
            </PillButton>
            <PillButton
              size="sm"
              variant="ghost"
              aria-label={habit.archivedAt ? t('restore') : t('archive')}
              title={habit.archivedAt ? t('restore') : t('archive')}
              onClick={() =>
                update.mutate({ id: habit.id, patch: { archived: !habit.archivedAt } })
              }
            >
              <Icon name={habit.archivedAt ? 'refresh' : 'archive'} className="size-4" />
            </PillButton>
            {!isWater ? (
              <PillButton
                size="sm"
                variant="ghost"
                className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                aria-label={t('delete')}
                title={t('delete')}
                onClick={() => {
                  if (window.confirm(t('deleteConfirm', { name: habit.name }))) {
                    remove.mutate(habit.id);
                  }
                }}
              >
                <Icon name="trash" className="size-4" />
              </PillButton>
            ) : null}
          </div>
        </div>

        {showStreakWall ? (
          <HabitHeatmap
            habitId={habit.id}
            target={habit.dailyTarget}
            today={today}
            weekStartsOn={weekStartsOn}
          />
        ) : null}
      </div>

      {confirmRevert ? (
        <ModalOverlay
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={`revert-${habit.id}`}
          className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
        >
          <ModalPanel className="w-full max-w-sm rounded-tile bg-white p-5 dark:bg-[#1d1e24]">
            <h2
              id={`revert-${habit.id}`}
              className="text-lg font-semibold text-ink dark:text-white"
            >
              {t('revertTitle')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('revertBody', { name: habit.name })}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <PillButton variant="outline" size="sm" onClick={() => setConfirmRevert(false)}>
                {t('cancel')}
              </PillButton>
              <PillButton
                variant="danger"
                size="sm"
                disabled={removeCheckIn.isPending}
                onClick={revert}
              >
                {t('revertConfirm')}
              </PillButton>
            </div>
          </ModalPanel>
        </ModalOverlay>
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
  const [showStreakWall, setShowStreakWall] = useState(true);
  const [flow, setFlow] = useState<'choose' | 'ai' | 'manual' | 'review' | 'draft' | null>(null);
  const [target, setTarget] = useState('');
  const [plannedHabits, setPlannedHabits] = useState<CreateHabitInput[]>([]);
  const [draftIndex, setDraftIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const habits = useHabitsQuery(includeArchived);
  const create = useCreateHabitMutation();
  const plan = useHabitPlanMutation();

  const closeAll = () => {
    setFlow(null);
    setPlannedHabits([]);
    setTarget('');
    setDraftIndex(null);
    setSaveError(false);
  };

  const openNew = () => {
    setFlow('choose');
    setPlannedHabits([]);
    setTarget('');
    setDraftIndex(null);
    setSaveError(false);
  };

  const generatePlan = () => {
    const trimmed = target.trim();
    if (!trimmed) return;
    plan.mutate(trimmed, {
      onSuccess: (data) => {
        setPlannedHabits(data.habits.map(planItemToDraft));
        setFlow('review');
      },
    });
  };

  const activeCount = (habits.data ?? []).filter((habit) => !habit.archivedAt).length;
  const overLimit = activeCount + plannedHabits.length > HABIT_ACTIVE_MAX;

  const savePlan = async () => {
    if (overLimit) return;
    setSaving(true);
    setSaveError(false);
    try {
      // Keep only the drafts that were not saved so a retry never duplicates
      // habits that already made it to the server.
      for (const [index, draft] of plannedHabits.entries()) {
        try {
          await create.mutateAsync(draft);
        } catch {
          setPlannedHabits(plannedHabits.slice(index));
          setSaveError(true);
          return;
        }
      }
      closeAll();
    } finally {
      setSaving(false);
    }
  };

  const frequencySummary = (draft: CreateHabitInput) =>
    draft.frequency === 'DAILY'
      ? t('summary.daily', { target: draft.dailyTarget })
      : draft.frequency === 'WEEKLY'
        ? t('summary.weekly', { target: draft.timesPerWeek ?? 1 })
        : t('summary.monthly', { target: draft.timesPerMonth ?? 1 });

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
              <PillButton
                size="sm"
                variant="outline"
                onClick={() => setShowStreakWall((value) => !value)}
              >
                <Icon name="calendar" className="size-4" />
                {showStreakWall ? t('hideHeatmap') : t('showHeatmap')}
              </PillButton>
              <PillButton onClick={openNew}>
                <Icon name="target" className="size-4" />
                {t('newHabit')}
              </PillButton>
            </div>
          </header>
        </Zone>
        <Zone>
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

          <div className="flex items-center justify-between gap-2 py-4">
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
                showStreakWall={showStreakWall}
                onEdit={(value) => setEditing(value)}
              />
            ))}
          </div>
        </Zone>

        {flow === 'choose' ? (
          <ModalOverlay
            role="dialog"
            aria-modal="true"
            aria-labelledby="habit-builder-title"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
          >
            <ModalPanel className="w-full max-w-2xl rounded-tile bg-white p-5 dark:bg-[#1d1e24]">
              <h2
                id="habit-builder-title"
                className="text-xl font-semibold text-ink dark:text-white"
              >
                {t('builder.title')}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('builder.body')}</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setFlow('ai')}
                  className="flex flex-col items-center justify-center gap-2 rounded-tile border border-black/10 p-6 text-center transition hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
                >
                  <span className="grid size-12 place-items-center rounded-full bg-lavender text-ink">
                    <Icon name="message-chatbot" className="size-6" />
                  </span>
                  <span className="text-sm font-semibold text-ink dark:text-white">
                    {t('builder.ai.title')}
                  </span>
                  <span className="text-xs text-muted-foreground">{t('builder.ai.body')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlow('manual')}
                  className="flex flex-col items-center justify-center gap-2 rounded-tile border border-black/10 p-6 text-center transition hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
                >
                  <span className="grid size-12 place-items-center rounded-full bg-sky text-ink">
                    <Icon name="pencil" className="size-6" />
                  </span>
                  <span className="text-sm font-semibold text-ink dark:text-white">
                    {t('builder.manual.title')}
                  </span>
                  <span className="text-xs text-muted-foreground">{t('builder.manual.body')}</span>
                </button>
              </div>
              <div className="mt-4 flex justify-end">
                <PillButton variant="outline" size="sm" onClick={closeAll}>
                  {t('builder.cancel')}
                </PillButton>
              </div>
            </ModalPanel>
          </ModalOverlay>
        ) : null}

        {flow === 'manual' ? (
          <ModalOverlay
            role="dialog"
            aria-modal="true"
            aria-labelledby="habit-manual-title"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
          >
            <ModalPanel className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-tile bg-white dark:bg-[#1d1e24]">
              <h2 id="habit-manual-title" className="sr-only">
                {t('builder.manual.title')}
              </h2>
              <HabitForm onClose={closeAll} onSaved={closeAll} />
            </ModalPanel>
          </ModalOverlay>
        ) : null}

        {flow === 'ai' ? (
          <ModalOverlay
            role="dialog"
            aria-modal="true"
            aria-labelledby="habit-ai-title"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
          >
            <ModalPanel className="w-full max-w-lg rounded-tile bg-white p-5 dark:bg-[#1d1e24]">
              <h2 id="habit-ai-title" className="text-xl font-semibold text-ink dark:text-white">
                {t('builder.ai.title')}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('builder.ai.body')}</p>
              <label className="mt-4 flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                {t('builder.targetLabel')}
                <Input
                  value={target}
                  maxLength={300}
                  placeholder={t('builder.targetPlaceholder')}
                  onChange={(event) => setTarget(event.target.value)}
                />
              </label>
              {plan.isError ? (
                <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
                  {t('builder.planError')}
                </p>
              ) : null}
              <div className="mt-4 flex justify-end gap-2">
                <PillButton variant="outline" size="sm" onClick={() => setFlow('choose')}>
                  {t('builder.back')}
                </PillButton>
                <PillButton
                  size="sm"
                  variant="sage"
                  disabled={!target.trim() || plan.isPending}
                  onClick={generatePlan}
                >
                  <Icon name="sparkles" className="size-4" />
                  {plan.isPending ? t('builder.planning') : t('builder.generate')}
                </PillButton>
              </div>
            </ModalPanel>
          </ModalOverlay>
        ) : null}

        {flow === 'review' ? (
          <ModalOverlay
            role="dialog"
            aria-modal="true"
            aria-labelledby="habit-review-title"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
          >
            <ModalPanel className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-tile bg-white p-5 dark:bg-[#1d1e24]">
              <h2
                id="habit-review-title"
                className="text-xl font-semibold text-ink dark:text-white"
              >
                {t('builder.reviewTitle')}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('builder.reviewBody')}</p>
              <ul className="mt-4 flex max-h-[50vh] flex-col divide-y divide-black/5 overflow-y-auto rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/10">
                {plannedHabits.map((draft, index) => (
                  <li key={index} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-lavender text-ink">
                      <Icon name={draft.icon} className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink dark:text-white">
                        {draft.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {draft.description || frequencySummary(draft)}
                      </p>
                    </div>
                    <PillButton
                      size="sm"
                      variant="ghost"
                      aria-label={t('builder.editDraft')}
                      title={t('builder.editDraft')}
                      onClick={() => {
                        setDraftIndex(index);
                        setFlow('draft');
                      }}
                    >
                      <Icon name="pencil" className="size-4" />
                    </PillButton>
                    <PillButton
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                      aria-label={t('builder.removeDraft')}
                      title={t('builder.removeDraft')}
                      onClick={() =>
                        setPlannedHabits((current) =>
                          current.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                    >
                      <Icon name="trash" className="size-4" />
                    </PillButton>
                  </li>
                ))}
              </ul>
              {plannedHabits.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">{t('builder.emptyDrafts')}</p>
              ) : null}
              {overLimit ? (
                <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
                  {t('builder.limitError', { max: HABIT_ACTIVE_MAX })}
                </p>
              ) : saveError ? (
                <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
                  {t('builder.saveError')}
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <PillButton
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setDraftIndex(null);
                    setFlow('draft');
                  }}
                >
                  <Icon name="plus" className="size-4" />
                  {t('builder.addDraft')}
                </PillButton>
                <div className="flex gap-2">
                  <PillButton variant="outline" size="sm" onClick={closeAll} disabled={saving}>
                    {t('builder.cancel')}
                  </PillButton>
                  <PillButton
                    size="sm"
                    variant="sage"
                    disabled={saving || plannedHabits.length === 0 || overLimit}
                    onClick={() => void savePlan()}
                  >
                    {saving ? t('builder.saving') : t('builder.saveAll')}
                  </PillButton>
                </div>
              </div>
            </ModalPanel>
          </ModalOverlay>
        ) : null}

        {flow === 'draft' ? (
          <ModalOverlay
            role="dialog"
            aria-modal="true"
            aria-labelledby="habit-draft-title"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
          >
            <ModalPanel className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-tile bg-white dark:bg-[#1d1e24]">
              <h2 id="habit-draft-title" className="sr-only">
                {draftIndex === null ? t('builder.addDraft') : t('builder.editDraft')}
              </h2>
              <HabitForm
                initialDraft={draftIndex !== null ? plannedHabits[draftIndex] : undefined}
                titleOverride={draftIndex === null ? t('builder.addDraft') : t('builder.editDraft')}
                onDraft={(draft) => {
                  setPlannedHabits((current) =>
                    draftIndex === null
                      ? [...current, draft]
                      : current.map((item, index) => (index === draftIndex ? draft : item)),
                  );
                  setFlow('review');
                }}
                onClose={() => setFlow('review')}
              />
            </ModalPanel>
          </ModalOverlay>
        ) : null}

        {editing ? (
          <ModalOverlay
            role="dialog"
            aria-modal="true"
            aria-labelledby="habit-edit-title"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
          >
            <ModalPanel className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-tile bg-white dark:bg-[#1d1e24]">
              <h2 id="habit-edit-title" className="sr-only">
                {t('edit')}
              </h2>
              <HabitForm
                habit={editing}
                onClose={() => setEditing(null)}
                onSaved={() => setEditing(null)}
              />
            </ModalPanel>
          </ModalOverlay>
        ) : null}
      </DashboardZones>
    </SkeletonHandoff>
  );
}
