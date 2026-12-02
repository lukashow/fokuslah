'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  HABIT_ACTIVE_WINDOW_DEFAULT,
  HABIT_DAILY_TARGET_MAX,
  HABIT_DAILY_TARGET_MIN,
  HABIT_ICON_NAMES,
  HABIT_INTERVAL_MINUTES_DEFAULT,
  HABIT_INTERVAL_MINUTES_MAX,
  HABIT_INTERVAL_MINUTES_MIN,
  HABIT_REMINDER_TIMES_MAX,
  HABIT_SCHEDULE_MODES,
  HABIT_TIMES_PER_MONTH_MAX,
  HABIT_TIMES_PER_MONTH_MIN,
  HABIT_TIMES_PER_WEEK_MAX,
  HABIT_TIMES_PER_WEEK_MIN,
} from '@fokuslah/shared';
import type { HabitFrequency, HabitScheduleMode, HabitIconName } from '@fokuslah/shared';
import type { CreateHabitInput, HabitWithStats, UpdateHabitInput } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';
import { PillButton } from '@/components/design';
import { useCreateHabitMutation, useUpdateHabitMutation } from './hooks';

const FREQUENCIES: HabitFrequency[] = ['DAILY', 'WEEKLY', 'MONTHLY'];

function reminderList(values: string[]): string[] {
  return values.map((value) => value.trim()).filter(Boolean);
}

export function HabitForm({
  habit,
  onClose,
  onSaved,
}: {
  habit?: HabitWithStats;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const t = useTranslations('habits.form');
  const create = useCreateHabitMutation();
  const update = useUpdateHabitMutation();
  const [name, setName] = useState(habit?.name ?? '');
  const [icon, setIcon] = useState<HabitIconName>(habit?.icon ?? 'target');
  const [frequency, setFrequency] = useState<HabitFrequency>(habit?.frequency ?? 'DAILY');
  const [timesPerWeek, setTimesPerWeek] = useState(habit?.timesPerWeek ?? 3);
  const [timesPerMonth, setTimesPerMonth] = useState(habit?.timesPerMonth ?? 4);
  const [dailyTarget, setDailyTarget] = useState(habit?.dailyTarget ?? 1);
  const [scheduleMode, setScheduleMode] = useState<HabitScheduleMode>(
    habit?.scheduleMode ?? 'TIME_OF_DAY',
  );
  const [remindersEnabled, setRemindersEnabled] = useState(habit?.remindersEnabled ?? true);
  const [reminderTimes, setReminderTimes] = useState<string[]>(
    habit?.reminderTimes.length ? habit.reminderTimes : [HABIT_ACTIVE_WINDOW_DEFAULT.activeFrom],
  );
  const [intervalMinutes, setIntervalMinutes] = useState(
    habit?.intervalMinutes ?? HABIT_INTERVAL_MINUTES_DEFAULT,
  );
  const [activeFrom, setActiveFrom] = useState(
    habit?.activeFrom ?? HABIT_ACTIVE_WINDOW_DEFAULT.activeFrom,
  );
  const [activeTo, setActiveTo] = useState(habit?.activeTo ?? HABIT_ACTIVE_WINDOW_DEFAULT.activeTo);
  const busy = create.isPending || update.isPending;
  const error = create.error ?? update.error;

  const setReminderAt = (index: number, value: string) => {
    setReminderTimes((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? value : item)),
    );
  };

  const submit = () => {
    const isDaily = frequency === 'DAILY';
    const body: CreateHabitInput = {
      name: name.trim(),
      icon,
      frequency,
      dailyTarget,
      ...(frequency === 'WEEKLY' ? { timesPerWeek } : {}),
      ...(frequency === 'MONTHLY' ? { timesPerMonth } : {}),
      scheduleMode: isDaily ? scheduleMode : 'TIME_OF_DAY',
      reminderTimes: isDaily && scheduleMode === 'TIME_OF_DAY' ? reminderList(reminderTimes) : [],
      remindersEnabled: isDaily
        ? scheduleMode === 'TIME_OF_DAY'
          ? remindersEnabled
          : true
        : false,
      ...(isDaily && scheduleMode === 'INTERVAL' ? { intervalMinutes, activeFrom, activeTo } : {}),
    };
    if (habit) {
      update.mutate(
        { id: habit.id, patch: body as UpdateHabitInput },
        { onSuccess: () => onSaved?.() },
      );
    } else {
      create.mutate(body, { onSuccess: () => onSaved?.() });
    }
  };

  return (
    <form
      className="flex flex-col gap-4 rounded-tile border border-black/10 p-4 dark:border-white/10"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-medium text-ink dark:text-white">
          {habit ? t('editTitle') : t('createTitle')}
        </h2>
        <button type="button" onClick={onClose} className="text-xs text-muted-foreground">
          {t('cancel')}
        </button>
      </div>

      <label className="flex flex-col gap-1 text-xs font-medium">
        {t('name')}
        <input
          required
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="rounded-control border border-black/10 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-white/10"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t('icon')}
          <select
            value={icon}
            onChange={(event) => setIcon(event.target.value as HabitIconName)}
            className="rounded-control border border-black/10 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-white/10"
          >
            {HABIT_ICON_NAMES.map((name) => (
              <option key={name} value={name}>
                {t(`iconValue.${name}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t('frequency')}
          <select
            value={frequency}
            onChange={(event) => setFrequency(event.target.value as HabitFrequency)}
            className="rounded-control border border-black/10 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-white/10"
          >
            {FREQUENCIES.map((value) => (
              <option key={value} value={value}>
                {t(`frequencyValue.${value}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {frequency === 'WEEKLY' ? (
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t('timesPerWeek')}
          <input
            type="number"
            min={HABIT_TIMES_PER_WEEK_MIN}
            max={HABIT_TIMES_PER_WEEK_MAX}
            value={timesPerWeek}
            onChange={(event) => setTimesPerWeek(Number(event.target.value))}
            className="rounded-control border border-black/10 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-white/10"
          />
        </label>
      ) : null}
      {frequency === 'MONTHLY' ? (
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t('timesPerMonth')}
          <input
            type="number"
            min={HABIT_TIMES_PER_MONTH_MIN}
            max={HABIT_TIMES_PER_MONTH_MAX}
            value={timesPerMonth}
            onChange={(event) => setTimesPerMonth(Number(event.target.value))}
            className="rounded-control border border-black/10 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-white/10"
          />
        </label>
      ) : null}
      {frequency === 'DAILY' ? (
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t('dailyTarget')}
          <input
            type="number"
            min={HABIT_DAILY_TARGET_MIN}
            max={HABIT_DAILY_TARGET_MAX}
            value={dailyTarget}
            onChange={(event) => setDailyTarget(Number(event.target.value))}
            className="rounded-control border border-black/10 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-white/10"
          />
        </label>
      ) : null}

      {frequency === 'DAILY' ? (
        <fieldset className="flex flex-col gap-3 rounded-control border border-black/10 p-3 dark:border-white/10">
          <legend className="px-1 text-xs font-medium">{t('schedule')}</legend>
          <div className="flex flex-wrap gap-2">
            {HABIT_SCHEDULE_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={scheduleMode === mode}
                onClick={() => setScheduleMode(mode)}
                className={`rounded-control px-3 py-1.5 text-xs font-medium ${
                  scheduleMode === mode
                    ? 'bg-ink text-white'
                    : 'bg-black/5 text-muted-foreground dark:bg-white/10'
                }`}
              >
                {t(`mode.${mode}`)}
              </button>
            ))}
          </div>

          {scheduleMode === 'TIME_OF_DAY' ? (
            <>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={remindersEnabled}
                  onChange={(event) => setRemindersEnabled(event.target.checked)}
                />
                {t('remindersEnabled')}
              </label>
              {remindersEnabled ? (
                <div className="flex flex-wrap gap-2">
                  {reminderTimes.map((value, index) => (
                    <input
                      key={index}
                      type="time"
                      value={value}
                      aria-label={t('reminderTime', { number: index + 1 })}
                      onChange={(event) => setReminderAt(index, event.target.value)}
                      className="rounded-control border border-black/10 bg-white px-2 py-1.5 text-sm dark:border-white/15 dark:bg-white/10"
                    />
                  ))}
                  {reminderTimes.length < HABIT_REMINDER_TIMES_MAX ? (
                    <button
                      type="button"
                      onClick={() =>
                        setReminderTimes((current) => [
                          ...current,
                          HABIT_ACTIVE_WINDOW_DEFAULT.activeTo,
                        ])
                      }
                      className="rounded-control border border-black/10 px-2 py-1.5 text-xs dark:border-white/15"
                    >
                      + {t('addReminder')}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs font-medium">
                {t('intervalMinutes')}
                <input
                  type="number"
                  min={HABIT_INTERVAL_MINUTES_MIN}
                  max={HABIT_INTERVAL_MINUTES_MAX}
                  value={intervalMinutes}
                  onChange={(event) => setIntervalMinutes(Number(event.target.value))}
                  className="rounded-control border border-black/10 bg-white px-2 py-1.5 text-sm dark:border-white/15 dark:bg-white/10"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                {t('activeFrom')}
                <input
                  type="time"
                  value={activeFrom}
                  onChange={(event) => setActiveFrom(event.target.value)}
                  className="rounded-control border border-black/10 bg-white px-2 py-1.5 text-sm dark:border-white/15 dark:bg-white/10"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                {t('activeTo')}
                <input
                  type="time"
                  value={activeTo}
                  onChange={(event) => setActiveTo(event.target.value)}
                  className="rounded-control border border-black/10 bg-white px-2 py-1.5 text-sm dark:border-white/15 dark:bg-white/10"
                />
              </label>
            </div>
          )}
        </fieldset>
      ) : (
        <p className="rounded-control bg-black/5 px-3 py-2 text-xs text-muted-foreground dark:bg-white/10">
          {t('noReminders')}
        </p>
      )}

      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('saveError')}
        </p>
      ) : null}

      <PillButton type="submit" disabled={busy || !name.trim()} className="w-fit">
        <Icon name="check" className="size-4" />
        {habit ? t('save') : t('create')}
      </PillButton>
    </form>
  );
}
