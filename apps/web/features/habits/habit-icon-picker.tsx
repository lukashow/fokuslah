'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { HABIT_ICON_NAMES } from '@fokuslah/shared';
import type { HabitIconName } from '@fokuslah/shared';
import { Icon, Popover, PopoverContent, PopoverTrigger } from '@fokuslah/ui';

/**
 * Habit icon picker: a trigger button that previews the selected icon and
 * opens a popover with the full `HABIT_ICON_NAMES` grid. Replaces the old
 * icon dropdown (labels-only Select) so users pick icons by sight (M6-01).
 */
export function HabitIconPicker({
  value,
  onChange,
  id,
  compact = false,
}: {
  value: HabitIconName;
  onChange: (value: HabitIconName) => void;
  /** Id of the trigger; the surrounding form label targets it with htmlFor. */
  id: string;
  /** Icon-only trigger for dense rows. */
  compact?: boolean;
}) {
  const t = useTranslations('habits.form');
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        className={
          compact
            ? 'grid size-10 place-items-center rounded-control border border-black/10 bg-white/80 text-ink outline-none transition focus:border-ink data-[state=open]:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white dark:data-[state=open]:border-white'
            : 'flex w-full items-center justify-between gap-2 rounded-control border border-black/10 bg-white/80 px-4 py-2.5 text-sm text-ink outline-none transition focus:border-ink data-[state=open]:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white dark:data-[state=open]:border-white'
        }
      >
        {compact ? (
          <Icon name={value} aria-hidden="true" className="size-4" />
        ) : (
          <>
            <span className="flex items-center gap-2">
              <Icon name={value} aria-hidden="true" className="size-4" />
              <span aria-hidden="true">{t(`iconValue.${value}`)}</span>
            </span>
            <Icon name="chevron-down" aria-hidden="true" className="size-4 shrink-0 opacity-60" />
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        <div role="grid" aria-label={t('iconGrid')} className="grid grid-cols-6 gap-1">
          {HABIT_ICON_NAMES.map((name) => {
            const selected = name === value;
            return (
              <button
                key={name}
                type="button"
                role="gridcell"
                aria-label={t(`iconValue.${name}`)}
                aria-selected={selected}
                title={t(`iconValue.${name}`)}
                onClick={() => {
                  onChange(name);
                  setOpen(false);
                }}
                className={`flex items-center justify-center rounded-lg p-2 transition outline-none focus-visible:ring-2 focus-visible:ring-ink dark:focus-visible:ring-white ${
                  selected
                    ? 'bg-ink text-white dark:bg-white dark:text-ink'
                    : 'text-ink hover:bg-black/5 dark:text-white dark:hover:bg-white/10'
                }`}
              >
                <Icon name={name} className="size-5" />
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
