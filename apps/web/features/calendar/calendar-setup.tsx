'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  FIXED_BLOCK_CATEGORIES,
  FLEXIBLE_BLOCK_CATEGORIES,
  WEEKDAYS,
  type FixedBlockCategory,
  type FlexibleBlockCategory,
  type Weekday,
} from '@fokuslah/shared';
import { Badge, PillButton, Surface } from '@/components/design';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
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

const COLORS = ['lavender', 'sky', 'sage', 'peach', 'rose', 'amber', 'violet', 'slate'] as const;
const TIMES = Array.from({ length: 96 }, (_, index) => {
  const minutes = index * 15;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});

interface AvailabilityDraft {
  weekday: Weekday;
  startTime: string;
  endTime: string;
  isPreferred: boolean;
}

export function CalendarSetup() {
  const t = useTranslations('calendarSetup');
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

  const toggle = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-normal tracking-tight text-ink dark:text-white">
            {t('title')}
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">{t('subtitle')}</p>
        </div>
        <Link
          href={APP_ROUTES.CALENDAR}
          className="rounded-control bg-ink px-4 py-2 text-xs font-medium text-white"
        >
          {t('back')}
        </Link>
      </header>

      <Surface className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-normal text-ink dark:text-white">
            {t('availability.title')}
          </h2>
          {drafts.length === 0 ? (
            <Badge variant="lavender">{t('availability.default')}</Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{t('availability.hint')}</p>
        <div className="flex flex-col gap-2">
          {drafts.map((window, index) => (
            <div
              key={index}
              className="flex flex-wrap items-end gap-2"
              data-testid="availability-row"
            >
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
                  <SelectTrigger className="w-auto px-2 py-1.5">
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
                  <Select
                    value={window[field]}
                    onValueChange={(value) =>
                      setWindows(
                        drafts.map((item, position) =>
                          position === index ? { ...item, [field]: value } : item,
                        ),
                      )
                    }
                  >
                    <SelectTrigger className="w-auto px-2 py-1.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIMES.map((time) => (
                        <SelectItem key={time} value={time}>
                          {time}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              ))}
              <label className="flex items-center gap-1 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={window.isPreferred}
                  onChange={(event) =>
                    setWindows(
                      drafts.map((item, position) =>
                        position === index ? { ...item, isPreferred: event.target.checked } : item,
                      ),
                    )
                  }
                />
                {t('availability.preferred')}
              </label>
              <PillButton
                variant="ghost"
                size="sm"
                onClick={() => setWindows(drafts.filter((_, position) => position !== index))}
              >
                {t('remove')}
              </PillButton>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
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
            {t('availability.add')}
          </PillButton>
          <PillButton
            size="sm"
            data-testid="availability-save"
            disabled={replaceAvailability.isPending}
            onClick={() => replaceAvailability.mutate({ windows: drafts })}
          >
            {t('save')}
          </PillButton>
          {replaceAvailability.isSuccess ? (
            <span className="self-center text-xs text-sage-foreground">{t('saved')}</span>
          ) : null}
        </div>
      </Surface>

      <Surface className="flex flex-col gap-4">
        <h2 className="text-lg font-normal text-ink dark:text-white">{t('fixed.title')}</h2>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!fixed.title.trim() || fixed.weekdays.length === 0) return;
            createFixed.mutate(
              { ...fixed, title: fixed.title.trim() },
              { onSuccess: () => setFixed({ ...fixed, title: '' }) },
            );
          }}
        >
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('fixed.name')}
            <input
              required
              maxLength={60}
              data-testid="fixed-title"
              value={fixed.title}
              onChange={(event) => setFixed({ ...fixed, title: event.target.value })}
              className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm text-ink dark:border-white/15 dark:bg-white/10 dark:text-white shadow-sm"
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
          <fieldset className="sm:col-span-2">
            <legend className="text-xs font-medium text-muted-foreground">{t('days')}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => (
                <label key={day} className="flex items-center gap-1 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={fixed.weekdays.includes(day)}
                    onChange={() => setFixed({ ...fixed, weekdays: toggle(fixed.weekdays, day) })}
                  />
                  {t(`weekdays.${day}`)}
                </label>
              ))}
            </div>
          </fieldset>
          {(['startTime', 'endTime'] as const).map((field) => (
            <label
              key={field}
              className="flex flex-col gap-1 text-xs font-medium text-muted-foreground"
            >
              {t(field === 'startTime' ? 'from' : 'to')}
              <select
                value={fixed[field]}
                onChange={(event) => setFixed({ ...fixed, [field]: event.target.value })}
                className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm text-ink dark:border-white/15 dark:bg-white/10 dark:text-white shadow-sm"
              >
                {TIMES.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('color')}
            <select
              value={fixed.color}
              onChange={(event) => setFixed({ ...fixed, color: event.target.value })}
              className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm text-ink dark:border-white/15 dark:bg-white/10 dark:text-white shadow-sm"
            >
              {COLORS.map((color) => (
                <option key={color} value={color}>
                  {t(`colors.${color}`)}
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-2">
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
            <input
              required
              maxLength={60}
              data-testid="flexible-title"
              value={flexible.title}
              onChange={(event) => setFlexible({ ...flexible, title: event.target.value })}
              className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm text-ink dark:border-white/15 dark:bg-white/10 dark:text-white shadow-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('flexible.category')}
            <select
              value={flexible.category}
              onChange={(event) =>
                setFlexible({ ...flexible, category: event.target.value as FlexibleBlockCategory })
              }
              className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm text-ink dark:border-white/15 dark:bg-white/10 dark:text-white shadow-sm"
            >
              {FLEXIBLE_BLOCK_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {t(`categories.${category}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('flexible.duration')}
            <input
              type="number"
              min={15}
              max={480}
              step={15}
              value={flexible.durationMinutes}
              onChange={(event) =>
                setFlexible({ ...flexible, durationMinutes: Number(event.target.value) || 15 })
              }
              className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm text-ink dark:border-white/15 dark:bg-white/10 dark:text-white shadow-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('flexible.times')}
            <input
              type="number"
              min={1}
              max={14}
              value={flexible.timesPerWeek}
              onChange={(event) =>
                setFlexible({ ...flexible, timesPerWeek: Number(event.target.value) || 1 })
              }
              className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm text-ink dark:border-white/15 dark:bg-white/10 dark:text-white shadow-sm"
            />
          </label>
          {(['windowStart', 'windowEnd'] as const).map((field) => (
            <label
              key={field}
              className="flex flex-col gap-1 text-xs font-medium text-muted-foreground"
            >
              {t(field === 'windowStart' ? 'from' : 'to')}
              <select
                value={flexible[field]}
                onChange={(event) => setFlexible({ ...flexible, [field]: event.target.value })}
                className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm text-ink dark:border-white/15 dark:bg-white/10 dark:text-white shadow-sm"
              >
                {TIMES.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t('color')}
            <select
              value={flexible.color}
              onChange={(event) => setFlexible({ ...flexible, color: event.target.value })}
              className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm text-ink dark:border-white/15 dark:bg-white/10 dark:text-white shadow-sm"
            >
              {COLORS.map((color) => (
                <option key={color} value={color}>
                  {t(`colors.${color}`)}
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-2">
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
