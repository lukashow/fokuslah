'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  HABIT_ACTIVE_WINDOW_DEFAULT,
  HABIT_DAILY_TARGET_MAX,
  HABIT_DAILY_TARGET_MIN,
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
import {
  Icon,
  Input,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@fokuslah/ui';
import { PillButton } from '@/components/design';
import { useCreateHabitMutation, useUpdateHabitMutation } from './hooks';
import { HabitIconPicker } from './habit-icon-picker';

const FREQUENCIES: HabitFrequency[] = ['DAILY', 'WEEKLY', 'MONTHLY'];

function reminderList(values: string[]): string[] {
  return values.map((value) => value.trim()).filter(Boolean);
}

export function HabitForm({
  habit,
  initialDraft,
  onDraft,
  titleOverride,
  onClose,
  onSaved,
}: {
  habit?: HabitWithStats;
  /** Local draft used by the AI plan review, before anything is saved. */
  initialDraft?: CreateHabitInput;
  /** When set, the form edits a local draft instead of calling the API. */
  onDraft?: (input: CreateHabitInput) => void;
  titleOverride?: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const t = useTranslations('habits.form');
  const create = useCreateHabitMutation();
  const update = useUpdateHabitMutation();
  const source = habit ?? initialDraft;
  const [name, setName] = useState(source?.name ?? '');
  const [description, setDescription] = useState(source?.description ?? '');
  const [icon, setIcon] = useState<HabitIconName>(source?.icon ?? 'target');
  const [frequency, setFrequency] = useState<HabitFrequency>(source?.frequency ?? 'DAILY');
  const [timesPerWeek, setTimesPerWeek] = useState(source?.timesPerWeek ?? 3);
  const [timesPerMonth, setTimesPerMonth] = useState(source?.timesPerMonth ?? 4);
  const [dailyTarget, setDailyTarget] = useState(source?.dailyTarget ?? 1);
  const [scheduleMode, setScheduleMode] = useState<HabitScheduleMode>(
    source?.scheduleMode ?? 'TIME_OF_DAY',
  );
  const [remindersEnabled, setRemindersEnabled] = useState(source?.remindersEnabled ?? true);
  const [reminderTimes, setReminderTimes] = useState<string[]>(
    source?.reminderTimes?.length ? source.reminderTimes : [HABIT_ACTIVE_WINDOW_DEFAULT.activeFrom],
  );
  const [intervalMinutes, setIntervalMinutes] = useState(
    source?.intervalMinutes ?? HABIT_INTERVAL_MINUTES_DEFAULT,
  );
  const [activeFrom, setActiveFrom] = useState(
    source?.activeFrom ?? HABIT_ACTIVE_WINDOW_DEFAULT.activeFrom,
  );
  const [activeTo, setActiveTo] = useState(
    source?.activeTo ?? HABIT_ACTIVE_WINDOW_DEFAULT.activeTo,
  );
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
      description: description.trim(),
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
    if (onDraft) {
      onDraft(body);
      return;
    }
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
          {titleOverride ?? (habit ? t('editTitle') : t('createTitle'))}
        </h2>
        <button type="button" onClick={onClose} className="text-xs text-muted-foreground">
          {t('cancel')}
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t('name')}
          <Input
            required
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div>
          <label htmlFor="habit-icon" className="sr-only">
            {t('icon')}
          </label>
          <HabitIconPicker id="habit-icon" value={icon} onChange={setIcon} compact />
        </div>
      </div>

      <label className="flex flex-col gap-1 text-xs font-medium">
        {t('description')}
        <textarea
          className="min-h-24 rounded-control border border-black/10 bg-white/80 px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted-foreground focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white"
          maxLength={500}
          rows={3}
          placeholder={t('descriptionPlaceholder')}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.45fr)] items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t('frequency')}
          <Select
            value={frequency}
            onValueChange={(value) => setFrequency(value as HabitFrequency)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FREQUENCIES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`frequencyValue.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          {t('dailyTarget')}
          <NumberInput
            min={HABIT_DAILY_TARGET_MIN}
            max={HABIT_DAILY_TARGET_MAX}
            value={dailyTarget}
            decrementLabel={t('dailyTargetDecrease')}
            incrementLabel={t('dailyTargetIncrease')}
            onChange={(event) => setDailyTarget(Number(event.target.value))}
          />
        </label>
      </div>

      {frequency === 'WEEKLY' ? (
        <label className="flex max-w-[16rem] flex-col gap-1 text-xs font-medium">
          {t('timesPerWeek')}
          <NumberInput
            min={HABIT_TIMES_PER_WEEK_MIN}
            max={HABIT_TIMES_PER_WEEK_MAX}
            value={timesPerWeek}
            decrementLabel={t('timesPerWeekDecrease')}
            incrementLabel={t('timesPerWeekIncrease')}
            onChange={(event) => setTimesPerWeek(Number(event.target.value))}
          />
        </label>
      ) : null}
      {frequency === 'MONTHLY' ? (
        <label className="flex max-w-[16rem] flex-col gap-1 text-xs font-medium">
          {t('timesPerMonth')}
          <NumberInput
            min={HABIT_TIMES_PER_MONTH_MIN}
            max={HABIT_TIMES_PER_MONTH_MAX}
            value={timesPerMonth}
            decrementLabel={t('timesPerMonthDecrease')}
            incrementLabel={t('timesPerMonthIncrease')}
            onChange={(event) => setTimesPerMonth(Number(event.target.value))}
          />
        </label>
      ) : null}

      {frequency === 'DAILY' ? (
        <fieldset className="flex flex-col gap-3 rounded-lg border border-black/10 p-3 dark:border-white/10">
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
                    <Input
                      key={index}
                      type="time"
                      variant="compact"
                      value={value}
                      aria-label={t('reminderTime', { number: index + 1 })}
                      onChange={(event) => setReminderAt(index, event.target.value)}
                    />
                  ))}
                  {reminderTimes.length < HABIT_REMINDER_TIMES_MAX ? (
                    <button
                      type="button"
                      onClick={() => setReminderTimes((current) => [...current, '19:00'])}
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
                <NumberInput
                  min={HABIT_INTERVAL_MINUTES_MIN}
                  max={HABIT_INTERVAL_MINUTES_MAX}
                  value={intervalMinutes}
                  decrementLabel={t('intervalMinutesDecrease')}
                  incrementLabel={t('intervalMinutesIncrease')}
                  onChange={(event) => setIntervalMinutes(Number(event.target.value))}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                {t('activeFrom')}
                <Input
                  type="time"
                  variant="compact"
                  value={activeFrom}
                  onChange={(event) => setActiveFrom(event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                {t('activeTo')}
                <Input
                  type="time"
                  variant="compact"
                  value={activeTo}
                  onChange={(event) => setActiveTo(event.target.value)}
                />
              </label>
            </div>
          )}
        </fieldset>
      ) : (
        <p className="rounded-lg bg-black/5 px-3 py-2 text-xs text-muted-foreground dark:bg-white/10">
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
        {onDraft ? t('applyDraft') : habit ? t('save') : t('create')}
      </PillButton>
    </form>
  );
}
