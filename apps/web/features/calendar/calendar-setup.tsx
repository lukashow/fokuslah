'use client';

import { useState } from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import type { FixedBlock, FlexibleBlock } from '@fokuslah/schemas';
import {
  FIXED_BLOCK_CATEGORIES,
  FLEXIBLE_BLOCK_CATEGORIES,
  WEEKDAYS,
  type FixedBlockCategory,
  type FlexibleBlockCategory,
  type Weekday,
} from '@fokuslah/shared';
import { Badge, PillButton, PillLink, Surface } from '@/components/design';
import { ModalOverlay, ModalPanel } from '@/components/motion/dashboard-motion';
import { cn } from '@fokuslah/ui/lib/utils';
import {
  ColorPicker,
  Icon,
  Input,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TimePicker,
} from '@fokuslah/ui';
import { APP_ROUTES } from '@fokuslah/shared';
import { ScheduleStep } from '@/features/users/onboarding/schedule-step';
import { scheduleWindows, type OnboardingDraft } from '@/features/users/onboarding/types';
import {
  useAvailabilityQuery,
  useCreateFixedBlockMutation,
  useCreateFlexibleBlockMutation,
  useDeleteFixedBlockMutation,
  useDeleteFlexibleBlockMutation,
  useFixedBlocksQuery,
  useFlexibleBlocksQuery,
  useReplaceAvailabilityMutation,
  useUpdateFixedBlockMutation,
  useUpdateFlexibleBlockMutation,
} from './hooks';
import { findAvailabilityOverlaps } from './availability';
import { WeeklyPreview } from './weekly-preview';
import { FixedExtractionDialog } from './fixed-extraction-dialog';

const COLORS = ['lavender', 'sky', 'sage', 'peach', 'rose', 'amber', 'violet', 'slate'] as const;
type Color = (typeof COLORS)[number];

const COLOR_SWATCH: Record<Color, string> = {
  lavender: 'bg-lavender',
  sky: 'bg-sky',
  sage: 'bg-sage',
  peach: 'bg-peach',
  rose: 'bg-rose-300',
  amber: 'bg-amber-300',
  violet: 'bg-violet-300',
  slate: 'bg-slate-300',
};

interface AvailabilityDraft {
  weekday: Weekday;
  startTime: string;
  endTime: string;
  isPreferred: boolean;
}

type FixedDraft = {
  title: string;
  category: FixedBlockCategory;
  weekdays: Weekday[];
  startTime: string;
  endTime: string;
  color: string;
};

type FlexibleDraft = {
  title: string;
  category: FlexibleBlockCategory;
  durationMinutes: number;
  timesPerWeek: number;
  allowedWeekdays: Weekday[];
  windowStart: string;
  windowEnd: string;
  color: string;
};

const EMPTY_FIXED: FixedDraft = {
  title: '',
  category: 'CLASS',
  weekdays: ['MONDAY'],
  startTime: '09:00',
  endTime: '10:00',
  color: 'sky',
};

const EMPTY_FLEXIBLE: FlexibleDraft = {
  title: '',
  category: 'EXERCISE',
  durationMinutes: 60,
  timesPerWeek: 3,
  allowedWeekdays: [...WEEKDAYS],
  windowStart: '18:00',
  windowEnd: '23:00',
  color: 'violet',
};

type DeleteTarget = { kind: 'fixed' | 'flexible'; id: string; title: string };

function swatch(color: string): string {
  return COLOR_SWATCH[color as Color] ?? 'bg-mist dark:bg-white/10';
}

function ColorDot({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; swatchClassName: string }[];
  label: string;
}) {
  return (
    <ColorPicker
      value={value}
      onValueChange={onChange}
      options={options}
      aria-label={label}
      className="size-10! shrink-0 justify-center p-0! [&>span>span.truncate]:hidden [&>span:last-child]:hidden"
    />
  );
}

function FixedFields({
  value,
  onChange,
  colorOptions,
  weekdayShort,
  t,
}: {
  value: FixedDraft;
  onChange: (value: FixedDraft) => void;
  colorOptions: { value: string; label: string; swatchClassName: string }[];
  weekdayShort: (day: Weekday) => string;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          {t('fixed.name')}
          <Input
            required
            maxLength={60}
            data-testid="fixed-title"
            value={value.title}
            onChange={(event) => onChange({ ...value, title: event.target.value })}
          />
        </label>
        <ColorDot
          value={value.color}
          onChange={(color) => onChange({ ...value, color })}
          options={colorOptions}
          label={t('color')}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          {t('fixed.category')}
          <Select
            value={value.category}
            onValueChange={(category) =>
              onChange({ ...value, category: category as FixedBlockCategory })
            }
          >
            <SelectTrigger className="px-3 py-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FIXED_BLOCK_CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {t(`categories.${category}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <fieldset className="min-w-0">
          <legend className="text-xs font-medium text-muted-foreground">{t('days')}</legend>
          <div className="mt-1 flex flex-wrap gap-1">
            {WEEKDAYS.map((day) => {
              const active = value.weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={active}
                  aria-label={t(`weekdays.${day}`)}
                  title={t(`weekdays.${day}`)}
                  onClick={() =>
                    onChange({
                      ...value,
                      weekdays: active
                        ? value.weekdays.filter((item) => item !== day)
                        : [...value.weekdays, day],
                    })
                  }
                  className={cn(
                    'rounded-control border px-2 py-1 text-[11px] font-medium transition-colors',
                    active
                      ? 'border-ink bg-ink text-white dark:border-white dark:bg-white dark:text-ink'
                      : 'border-black/10 bg-white/70 text-muted-foreground hover:bg-black/5 dark:border-white/15 dark:bg-white/10 dark:hover:bg-white/15',
                  )}
                >
                  {weekdayShort(day)}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(['startTime', 'endTime'] as const).map((field) => (
          <label
            key={field}
            className="flex flex-col gap-1 text-xs font-medium text-muted-foreground"
          >
            {t(field === 'startTime' ? 'from' : 'to')}
            <TimePicker
              className="w-full"
              value={value[field]}
              onValueChange={(time) => onChange({ ...value, [field]: time })}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

function FlexibleFields({
  value,
  onChange,
  colorOptions,
  weekdayShort,
  t,
  showCategory = false,
}: {
  value: FlexibleDraft;
  onChange: (value: FlexibleDraft) => void;
  colorOptions: { value: string; label: string; swatchClassName: string }[];
  weekdayShort: (day: Weekday) => string;
  t: ReturnType<typeof useTranslations>;
  showCategory?: boolean;
}) {
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          {t('flexible.name')}
          <Input
            required
            maxLength={60}
            data-testid="flexible-title"
            value={value.title}
            onChange={(event) => onChange({ ...value, title: event.target.value })}
          />
        </label>
        <ColorDot
          value={value.color}
          onChange={(color) => onChange({ ...value, color })}
          options={colorOptions}
          label={t('color')}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          {t('flexible.duration')}
          <NumberInput
            min={15}
            max={480}
            step={15}
            value={value.durationMinutes}
            decrementLabel={t('flexible.durationDecrease')}
            incrementLabel={t('flexible.durationIncrease')}
            onChange={(event) =>
              onChange({ ...value, durationMinutes: Number(event.target.value) || 15 })
            }
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          {t('flexible.times')}
          <NumberInput
            min={1}
            max={14}
            value={value.timesPerWeek}
            decrementLabel={t('flexible.timesDecrease')}
            incrementLabel={t('flexible.timesIncrease')}
            onChange={(event) =>
              onChange({ ...value, timesPerWeek: Number(event.target.value) || 1 })
            }
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(['windowStart', 'windowEnd'] as const).map((field) => (
          <label
            key={field}
            className="flex flex-col gap-1 text-xs font-medium text-muted-foreground"
          >
            {t(field === 'windowStart' ? 'from' : 'to')}
            <TimePicker
              className="w-full"
              value={value[field]}
              onValueChange={(time) => onChange({ ...value, [field]: time })}
            />
          </label>
        ))}
      </div>
      {showCategory ? (
        <>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('flexible.category')}
            <Select
              value={value.category}
              onValueChange={(category) =>
                onChange({ ...value, category: category as FlexibleBlockCategory })
              }
            >
              <SelectTrigger className="px-3 py-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FLEXIBLE_BLOCK_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {t(`categories.${category}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <fieldset className="min-w-0">
            <legend className="text-xs font-medium text-muted-foreground">{t('days')}</legend>
            <div className="mt-1 flex flex-wrap gap-1">
              {WEEKDAYS.map((day) => {
                const active = value.allowedWeekdays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={active}
                    aria-label={t(`weekdays.${day}`)}
                    title={t(`weekdays.${day}`)}
                    onClick={() =>
                      onChange({
                        ...value,
                        allowedWeekdays: active
                          ? value.allowedWeekdays.filter((item) => item !== day)
                          : [...value.allowedWeekdays, day],
                      })
                    }
                    className={cn(
                      'rounded-control border px-2 py-1 text-[11px] font-medium transition-colors',
                      active
                        ? 'border-ink bg-ink text-white dark:border-white dark:bg-white dark:text-ink'
                        : 'border-black/10 bg-white/70 text-muted-foreground hover:bg-black/5 dark:border-white/15 dark:bg-white/10 dark:hover:bg-white/15',
                    )}
                  >
                    {weekdayShort(day)}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </>
      ) : null}
    </div>
  );
}

export function CalendarSetup() {
  const t = useTranslations('calendarSetup');
  const format = useFormatter();
  const colorOptions = COLORS.map((color) => ({
    value: color,
    label: t(`colors.${color}`),
    swatchClassName: COLOR_SWATCH[color],
  }));
  const weekdayShort = (day: Weekday) =>
    format.dateTime(new Date(Date.UTC(2024, 0, WEEKDAYS.indexOf(day) + 1)), {
      weekday: 'short',
      timeZone: 'UTC',
    });

  const availability = useAvailabilityQuery();
  const replaceAvailability = useReplaceAvailabilityMutation();
  const fixedBlocks = useFixedBlocksQuery();
  const createFixed = useCreateFixedBlockMutation();
  const updateFixed = useUpdateFixedBlockMutation();
  const deleteFixed = useDeleteFixedBlockMutation();
  const flexibleBlocks = useFlexibleBlocksQuery();
  const createFlexible = useCreateFlexibleBlockMutation();
  const updateFlexible = useUpdateFlexibleBlockMutation();
  const deleteFlexible = useDeleteFlexibleBlockMutation();

  const [windows, setWindows] = useState<AvailabilityDraft[] | null>(null);
  const [fixed, setFixed] = useState<FixedDraft>(EMPTY_FIXED);
  const [flexible, setFlexible] = useState<FlexibleDraft>(EMPTY_FLEXIBLE);
  const [editingFixed, setEditingFixed] = useState<{ id: string; draft: FixedDraft } | null>(null);
  const [editingFlexible, setEditingFlexible] = useState<{
    id: string;
    draft: FlexibleDraft;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [quickDraft, setQuickDraft] = useState<OnboardingDraft | null>(null);
  const [extractOpen, setExtractOpen] = useState(false);

  const drafts: AvailabilityDraft[] =
    windows ??
    (availability.data ?? []).map((window) => ({
      weekday: window.weekday,
      startTime: window.startTime,
      endTime: window.endTime,
      isPreferred: window.isPreferred,
    }));

  const availabilityOverlaps = findAvailabilityOverlaps(drafts);
  const conflictingRows = new Set(
    availabilityOverlaps.flatMap((overlap) => [overlap.firstIndex, overlap.secondIndex]),
  );
  const hasAvailabilityOverlap = availabilityOverlaps.length > 0;

  const duplicateWindow = (index: number) => {
    const copy = { ...drafts[index] };
    if (!copy) return;
    setWindows([...drafts.slice(0, index + 1), copy, ...drafts.slice(index + 1)]);
  };

  const openQuickSetup = () => {
    const existing = availability.data ?? [];
    const days = [...new Set(existing.map((window) => window.weekday))];
    const first = existing[0];
    setQuickDraft({
      category: null,
      aims: [],
      dailyMinutes: 60,
      weeklyMinutes: 0,
      monthlyMinutes: 0,
      customBreakdown: false,
      days: days.length > 0 ? days : [...WEEKDAYS],
      windows: ['CUSTOM'],
      startTime: first?.startTime ?? '09:00',
      endTime: first?.endTime ?? '12:00',
    });
  };

  const updateQuick = (patch: Partial<OnboardingDraft>) =>
    setQuickDraft((current) => (current ? { ...current, ...patch } : current));

  const applyQuickSetup = () => {
    if (!quickDraft) return;
    replaceAvailability.mutate(
      { windows: scheduleWindows(quickDraft) },
      { onSuccess: () => setQuickDraft(null) },
    );
  };

  const startEditFixed = (block: FixedBlock) =>
    setEditingFixed({
      id: block.id,
      draft: {
        title: block.title,
        category: block.category,
        weekdays: block.weekdays,
        startTime: block.startTime,
        endTime: block.endTime,
        color: block.color,
      },
    });

  const startEditFlexible = (block: FlexibleBlock) =>
    setEditingFlexible({
      id: block.id,
      draft: {
        title: block.title,
        category: block.category,
        durationMinutes: block.durationMinutes,
        timesPerWeek: block.timesPerWeek,
        allowedWeekdays: block.allowedWeekdays,
        windowStart: block.windowStart,
        windowEnd: block.windowEnd,
        color: block.color,
      },
    });

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'fixed') {
      deleteFixed.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
    } else {
      deleteFlexible.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-normal tracking-tight text-ink dark:text-white">
            {t('title')}
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">{t('subtitle')}</p>
        </div>
        <PillLink href={APP_ROUTES.CALENDAR} variant="primary" size="sm">
          {t('back')}
        </PillLink>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <Surface className="flex h-full min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-normal text-ink dark:text-white">
              {t('availability.title')}
            </h2>
            <div className="flex items-center gap-2">
              {drafts.length === 0 ? (
                <Badge variant="lavender">{t('availability.default')}</Badge>
              ) : null}
              <PillButton size="sm" variant="outline" onClick={openQuickSetup}>
                <Icon name="sparkles" className="size-3.5" />
                {t('availability.quickSetup')}
              </PillButton>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t('availability.hint')}</p>
          <div className="grid w-full grid-cols-[max-content_max-content_max-content_auto] items-end gap-2 overflow-x-auto">
            {drafts.map((window, index) => (
              <div key={index} className="contents" data-testid="availability-row">
                <label className="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">
                  {t('day')}
                  <Select
                    value={window.weekday}
                    onValueChange={(value) =>
                      setWindows(
                        drafts.map((item, position) =>
                          position === index ? { ...item, weekday: value as Weekday } : item,
                        ),
                      )
                    }
                  >
                    <SelectTrigger className="w-full px-2 py-1.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WEEKDAYS.map((day) => (
                        <SelectItem key={day} value={day}>
                          {t(`weekdays.${day}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                {(['startTime', 'endTime'] as const).map((field) => (
                  <label
                    key={field}
                    className="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground"
                  >
                    {t(field === 'startTime' ? 'from' : 'to')}
                    <TimePicker
                      value={window[field]}
                      invalid={conflictingRows.has(index)}
                      aria-label={`${t(`weekdays.${window.weekday}`)} ${t(
                        field === 'startTime' ? 'from' : 'to',
                      )}`}
                      onValueChange={(value) =>
                        setWindows(
                          drafts.map((item, position) =>
                            position === index ? { ...item, [field]: value } : item,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <div className="flex items-center gap-1 justify-self-end">
                  <PillButton
                    variant="ghost"
                    size="sm"
                    aria-label={t('availability.duplicate')}
                    title={t('availability.duplicate')}
                    onClick={() => duplicateWindow(index)}
                  >
                    <Icon name="plus" className="size-3.5" />
                  </PillButton>
                  <PillButton
                    variant="ghost"
                    size="sm"
                    aria-label={t('remove')}
                    title={t('remove')}
                    className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                    onClick={() => setWindows(drafts.filter((_, position) => position !== index))}
                  >
                    <Icon name="trash" className="size-3.5" />
                  </PillButton>
                </div>
              </div>
            ))}
          </div>
          {hasAvailabilityOverlap ? (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {t('availability.overlap')}
            </p>
          ) : null}
          <div className="mt-auto flex flex-wrap gap-2">
            <PillButton
              variant="ghost"
              size="sm"
              onClick={() =>
                setWindows([
                  ...drafts,
                  { weekday: 'MONDAY', startTime: '09:00', endTime: '12:00', isPreferred: false },
                ])
              }
            >
              <Icon name="plus" className="size-3.5" />
              {t('availability.add')}
            </PillButton>
            <PillButton
              variant="sage"
              size="sm"
              data-testid="availability-save"
              disabled={replaceAvailability.isPending || hasAvailabilityOverlap}
              onClick={() => {
                if (hasAvailabilityOverlap) return;
                replaceAvailability.mutate({ windows: drafts });
              }}
            >
              {t('save')}
            </PillButton>
            {replaceAvailability.isSuccess ? (
              <span className="self-center text-xs text-sage-foreground">{t('saved')}</span>
            ) : null}
          </div>
        </Surface>
        <WeeklyPreview windows={drafts} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Surface className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-normal text-ink dark:text-white">{t('fixed.title')}</h2>
            <PillButton variant="outline" size="sm" onClick={() => setExtractOpen(true)}>
              <Icon name="sparkles" className="size-4" />
              {t('extract.button')}
            </PillButton>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!fixed.title.trim() || fixed.weekdays.length === 0) return;
              createFixed.mutate(
                { ...fixed, title: fixed.title.trim() },
                { onSuccess: () => setFixed(EMPTY_FIXED) },
              );
            }}
          >
            <FixedFields
              value={fixed}
              onChange={setFixed}
              colorOptions={colorOptions}
              weekdayShort={weekdayShort}
              t={t}
            />
            <div className="mt-3 flex justify-end">
              <PillButton
                type="submit"
                size="sm"
                data-testid="fixed-submit"
                disabled={createFixed.isPending}
              >
                {t('fixed.add')}
              </PillButton>
            </div>
          </form>
          <ul className="flex max-h-72 flex-col divide-y divide-black/5 overflow-y-auto rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/10">
            {(fixedBlocks.data ?? []).map((block) => (
              <li key={block.id} className="flex items-center gap-2 px-3 py-2">
                <span
                  aria-hidden="true"
                  className={cn('size-3 shrink-0 rounded-full', swatch(block.color))}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink dark:text-white">
                    {block.title}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {t(`categories.${block.category}`)} ·{' '}
                    {block.weekdays.map((day) => weekdayShort(day)).join(', ')} · {block.startTime}–
                    {block.endTime}
                  </span>
                </span>
                <PillButton
                  variant="ghost"
                  size="sm"
                  aria-label={t('edit')}
                  title={t('edit')}
                  onClick={() => startEditFixed(block)}
                >
                  <Icon name="pencil" className="size-3.5" />
                </PillButton>
                <PillButton
                  variant="ghost"
                  size="sm"
                  aria-label={t('remove')}
                  title={t('remove')}
                  className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                  onClick={() =>
                    setDeleteTarget({ kind: 'fixed', id: block.id, title: block.title })
                  }
                >
                  <Icon name="trash" className="size-3.5" />
                </PillButton>
              </li>
            ))}
          </ul>
        </Surface>

        <Surface className="flex min-w-0 flex-col gap-4">
          <h2 className="text-lg font-normal text-ink dark:text-white">{t('flexible.title')}</h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!flexible.title.trim()) return;
              createFlexible.mutate(
                { ...flexible, title: flexible.title.trim(), isActive: true },
                { onSuccess: () => setFlexible(EMPTY_FLEXIBLE) },
              );
            }}
          >
            <FlexibleFields
              value={flexible}
              onChange={setFlexible}
              colorOptions={colorOptions}
              weekdayShort={weekdayShort}
              t={t}
            />
            <div className="mt-3 flex justify-end">
              <PillButton
                type="submit"
                size="sm"
                data-testid="flexible-submit"
                disabled={createFlexible.isPending}
              >
                {t('flexible.add')}
              </PillButton>
            </div>
          </form>
          <ul className="flex max-h-72 flex-col divide-y divide-black/5 overflow-y-auto rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/10">
            {(flexibleBlocks.data ?? []).map((block) => (
              <li key={block.id} className="flex items-center gap-2 px-3 py-2">
                <span
                  aria-hidden="true"
                  className={cn('size-3 shrink-0 rounded-full', swatch(block.color))}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink dark:text-white">
                    {block.title}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {block.durationMinutes} min × {block.timesPerWeek} · {block.windowStart}–
                    {block.windowEnd}
                  </span>
                </span>
                <PillButton
                  variant="ghost"
                  size="sm"
                  aria-label={t('edit')}
                  title={t('edit')}
                  onClick={() => startEditFlexible(block)}
                >
                  <Icon name="pencil" className="size-3.5" />
                </PillButton>
                <PillButton
                  variant="ghost"
                  size="sm"
                  aria-label={t('remove')}
                  title={t('remove')}
                  className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                  onClick={() =>
                    setDeleteTarget({ kind: 'flexible', id: block.id, title: block.title })
                  }
                >
                  <Icon name="trash" className="size-3.5" />
                </PillButton>
              </li>
            ))}
          </ul>
        </Surface>
      </div>

      {quickDraft ? (
        <ModalOverlay
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-setup-title"
          className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
        >
          <ModalPanel className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-tile bg-white p-5 dark:bg-[#1d1e24]">
            <h2 id="quick-setup-title" className="sr-only">
              {t('availability.quickSetup')}
            </h2>
            <ScheduleStep
              draft={quickDraft}
              onDays={(days) => updateQuick({ days })}
              onWindows={(windows) => updateQuick({ windows })}
              onTime={(field, value) => updateQuick({ [field]: value })}
            />
            <div className="mt-4 flex justify-end gap-2">
              <PillButton variant="outline" size="sm" onClick={() => setQuickDraft(null)}>
                {t('discard')}
              </PillButton>
              <PillButton
                variant="sage"
                size="sm"
                disabled={replaceAvailability.isPending}
                onClick={applyQuickSetup}
              >
                {t('availability.quickSetupApply')}
              </PillButton>
            </div>
          </ModalPanel>
        </ModalOverlay>
      ) : null}

      {editingFixed ? (
        <ModalOverlay
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-fixed-title"
          className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
        >
          <ModalPanel className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-tile bg-white p-5 dark:bg-[#1d1e24]">
            <h2 id="edit-fixed-title" className="text-lg font-semibold text-ink dark:text-white">
              {t('fixed.editTitle')}
            </h2>
            <div className="mt-3">
              <FixedFields
                value={editingFixed.draft}
                onChange={(draft) => setEditingFixed({ ...editingFixed, draft })}
                colorOptions={colorOptions}
                weekdayShort={weekdayShort}
                t={t}
              />
            </div>
            {updateFixed.isError ? (
              <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
                {t('saveError')}
              </p>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <PillButton
                variant="outline"
                size="sm"
                onClick={() => setEditingFixed(null)}
                disabled={updateFixed.isPending}
              >
                {t('discard')}
              </PillButton>
              <PillButton
                variant="sage"
                size="sm"
                disabled={updateFixed.isPending || !editingFixed.draft.title.trim()}
                onClick={() =>
                  updateFixed.mutate(
                    {
                      id: editingFixed.id,
                      patch: { ...editingFixed.draft, title: editingFixed.draft.title.trim() },
                    },
                    { onSuccess: () => setEditingFixed(null) },
                  )
                }
              >
                {t('save')}
              </PillButton>
            </div>
          </ModalPanel>
        </ModalOverlay>
      ) : null}

      {editingFlexible ? (
        <ModalOverlay
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-flexible-title"
          className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
        >
          <ModalPanel className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-tile bg-white p-5 dark:bg-[#1d1e24]">
            <h2 id="edit-flexible-title" className="text-lg font-semibold text-ink dark:text-white">
              {t('flexible.editTitle')}
            </h2>
            <div className="mt-3">
              <FlexibleFields
                value={editingFlexible.draft}
                onChange={(draft) => setEditingFlexible({ ...editingFlexible, draft })}
                colorOptions={colorOptions}
                weekdayShort={weekdayShort}
                t={t}
                showCategory
              />
            </div>
            {updateFlexible.isError ? (
              <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
                {t('saveError')}
              </p>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <PillButton
                variant="outline"
                size="sm"
                onClick={() => setEditingFlexible(null)}
                disabled={updateFlexible.isPending}
              >
                {t('discard')}
              </PillButton>
              <PillButton
                variant="sage"
                size="sm"
                disabled={updateFlexible.isPending || !editingFlexible.draft.title.trim()}
                onClick={() =>
                  updateFlexible.mutate(
                    {
                      id: editingFlexible.id,
                      patch: {
                        ...editingFlexible.draft,
                        title: editingFlexible.draft.title.trim(),
                      },
                    },
                    { onSuccess: () => setEditingFlexible(null) },
                  )
                }
              >
                {t('save')}
              </PillButton>
            </div>
          </ModalPanel>
        </ModalOverlay>
      ) : null}

      <FixedExtractionDialog open={extractOpen} onClose={() => setExtractOpen(false)} />

      {deleteTarget ? (
        <ModalOverlay
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-block-title"
          className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
        >
          <ModalPanel className="w-full max-w-sm rounded-tile bg-white p-5 dark:bg-[#1d1e24]">
            <h2 id="delete-block-title" className="text-lg font-semibold text-ink dark:text-white">
              {t('confirmDeleteTitle')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('confirmDeleteBody', { title: deleteTarget.title })}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <PillButton variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
                {t('discard')}
              </PillButton>
              <PillButton
                variant="danger"
                size="sm"
                disabled={deleteFixed.isPending || deleteFlexible.isPending}
                onClick={confirmDelete}
              >
                {t('delete')}
              </PillButton>
            </div>
          </ModalPanel>
        </ModalOverlay>
      ) : null}
    </div>
  );
}
