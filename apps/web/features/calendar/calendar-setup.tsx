'use client';

import { useState } from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import {
  FIXED_BLOCK_CATEGORIES,
  FLEXIBLE_BLOCK_CATEGORIES,
  WEEKDAYS,
  type FixedBlockCategory,
  type FlexibleBlockCategory,
  type Weekday,
} from '@fokuslah/shared';
import { Badge, PillButton, PillLink, Surface } from '@/components/design';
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
import {
  useAvailabilityQuery,
  useCreateFixedBlockMutation,
  useCreateFlexibleBlockMutation,
  useDeleteFixedBlockMutation,
  useDeleteFlexibleBlockMutation,
  useFixedBlocksQuery,
  useFlexibleBlocksQuery,
  useReplaceAvailabilityMutation,
} from './hooks';
import { findAvailabilityOverlaps } from './availability';
import { WeeklyPreview } from './weekly-preview';

const COLORS = ['lavender', 'sky', 'sage', 'peach', 'rose', 'amber', 'violet', 'slate'] as const;

const COLOR_SWATCH: Record<(typeof COLORS)[number], string> = {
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
  const deleteFixed = useDeleteFixedBlockMutation();
  const flexibleBlocks = useFlexibleBlocksQuery();
  const createFlexible = useCreateFlexibleBlockMutation();
  const deleteFlexible = useDeleteFlexibleBlockMutation();

  const [windows, setWindows] = useState<AvailabilityDraft[] | null>(null);
  const drafts: AvailabilityDraft[] =
    windows ??
    (availability.data ?? []).map((window) => ({
      weekday: window.weekday,
      startTime: window.startTime,
      endTime: window.endTime,
      isPreferred: window.isPreferred,
    }));

  // FR-CAL-03: mirror the server's overlap check so the user sees the conflict
  // before saving (cross-midnight and week-wrap included).
  const availabilityOverlaps = findAvailabilityOverlaps(drafts);
  const conflictingRows = new Set(
    availabilityOverlaps.flatMap((overlap) => [overlap.firstIndex, overlap.secondIndex]),
  );
  const hasAvailabilityOverlap = availabilityOverlaps.length > 0;

  const [fixed, setFixed] = useState({
    title: '',
    category: 'CLASS' as FixedBlockCategory,
    weekdays: ['MONDAY'] as Weekday[],
    startTime: '09:00',
    endTime: '10:00',
    color: 'sky',
  });
  const [flexible, setFlexible] = useState({
    title: '',
    category: 'EXERCISE' as FlexibleBlockCategory,
    durationMinutes: 60,
    timesPerWeek: 3,
    allowedWeekdays: [...WEEKDAYS] as Weekday[],
    windowStart: '18:00',
    windowEnd: '23:00',
    color: 'violet',
  });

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
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-normal text-ink dark:text-white">
              {t('availability.title')}
            </h2>
            {drafts.length === 0 ? (
              <Badge variant="lavender">{t('availability.default')}</Badge>
            ) : null}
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
                <PillButton
                  variant="ghost"
                  size="sm"
                  aria-label={t('remove')}
                  title={t('remove')}
                  className="justify-self-end text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                  onClick={() => setWindows(drafts.filter((_, position) => position !== index))}
                >
                  <Icon name="trash" className="size-3.5" />
                </PillButton>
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

      <Surface className="flex flex-col gap-4">
        <h2 className="text-lg font-normal text-ink dark:text-white">{t('fixed.title')}</h2>
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!fixed.title.trim() || fixed.weekdays.length === 0) return;
            createFixed.mutate(
              { ...fixed, title: fixed.title.trim() },
              { onSuccess: () => setFixed({ ...fixed, title: '' }) },
            );
          }}
        >
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
            {t('fixed.name')}
            <Input
              required
              maxLength={60}
              data-testid="fixed-title"
              value={fixed.title}
              onChange={(event) => setFixed({ ...fixed, title: event.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('fixed.category')}
            <Select
              value={fixed.category}
              onValueChange={(value) =>
                setFixed({ ...fixed, category: value as FixedBlockCategory })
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
                const active = fixed.weekdays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={active}
                    aria-label={t(`weekdays.${day}`)}
                    title={t(`weekdays.${day}`)}
                    onClick={() =>
                      setFixed({
                        ...fixed,
                        weekdays: active
                          ? fixed.weekdays.filter((item) => item !== day)
                          : [...fixed.weekdays, day],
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
          {(['startTime', 'endTime'] as const).map((field) => (
            <label
              key={field}
              className="flex flex-col gap-1 text-xs font-medium text-muted-foreground"
            >
              {t(field === 'startTime' ? 'from' : 'to')}
              <TimePicker
                className="w-full"
                value={fixed[field]}
                onValueChange={(value) => setFixed({ ...fixed, [field]: value })}
              />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('color')}
            <ColorPicker
              value={fixed.color}
              onValueChange={(value) => setFixed({ ...fixed, color: value })}
              options={colorOptions}
            />
          </label>
          <div className="flex items-end justify-end">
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
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          {(fixedBlocks.data ?? []).map((block) => (
            <li key={block.id} className="flex items-center justify-between gap-2">
              <span>
                {block.title} · {block.startTime}–{block.endTime}
              </span>
              <PillButton variant="ghost" size="sm" onClick={() => deleteFixed.mutate(block.id)}>
                {t('remove')}
              </PillButton>
            </li>
          ))}
        </ul>
      </Surface>

      <Surface className="flex flex-col gap-4">
        <h2 className="text-lg font-normal text-ink dark:text-white">{t('flexible.title')}</h2>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!flexible.title.trim()) return;
            createFlexible.mutate(
              { ...flexible, title: flexible.title.trim(), isActive: true },
              { onSuccess: () => setFlexible({ ...flexible, title: '' }) },
            );
          }}
        >
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('flexible.name')}
            <Input
              required
              maxLength={60}
              data-testid="flexible-title"
              value={flexible.title}
              onChange={(event) => setFlexible({ ...flexible, title: event.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('flexible.category')}
            <Select
              value={flexible.category}
              onValueChange={(value) =>
                setFlexible({ ...flexible, category: value as FlexibleBlockCategory })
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
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('flexible.duration')}
            <NumberInput
              min={15}
              max={480}
              step={15}
              value={flexible.durationMinutes}
              decrementLabel={t('flexible.durationDecrease')}
              incrementLabel={t('flexible.durationIncrease')}
              onChange={(event) =>
                setFlexible({ ...flexible, durationMinutes: Number(event.target.value) || 15 })
              }
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('flexible.times')}
            <NumberInput
              min={1}
              max={14}
              value={flexible.timesPerWeek}
              decrementLabel={t('flexible.timesDecrease')}
              incrementLabel={t('flexible.timesIncrease')}
              onChange={(event) =>
                setFlexible({ ...flexible, timesPerWeek: Number(event.target.value) || 1 })
              }
            />
          </label>
          {(['windowStart', 'windowEnd'] as const).map((field) => (
            <label
              key={field}
              className="flex flex-col gap-1 text-xs font-medium text-muted-foreground"
            >
              {t(field === 'windowStart' ? 'from' : 'to')}
              <TimePicker
                className="w-full"
                value={flexible[field]}
                onValueChange={(value) => setFlexible({ ...flexible, [field]: value })}
              />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('color')}
            <ColorPicker
              value={flexible.color}
              onValueChange={(value) => setFlexible({ ...flexible, color: value })}
              options={colorOptions}
            />
          </label>
          <div className="flex justify-end sm:col-span-2">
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
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          {(flexibleBlocks.data ?? []).map((block) => (
            <li key={block.id} className="flex items-center justify-between gap-2">
              <span>
                {block.title} · {block.durationMinutes} min × {block.timesPerWeek}
              </span>
              <PillButton variant="ghost" size="sm" onClick={() => deleteFlexible.mutate(block.id)}>
                {t('remove')}
              </PillButton>
            </li>
          ))}
        </ul>
      </Surface>
    </div>
  );
}
