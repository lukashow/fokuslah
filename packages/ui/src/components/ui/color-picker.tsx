'use client';

import * as React from 'react';
import { cn } from '@fokuslah/ui/lib/utils';
import { ICONS } from '../../icons/registry';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

export interface ColorOption {
  value: string;
  label: string;
  /** Tailwind background class for the swatch (a design token, never a hex). */
  swatchClassName: string;
}

export interface ColorPickerProps {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly ColorOption[];
  className?: string;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'data-testid'?: string;
}

/**
 * shadcn/ui color picker composition (Popover + swatch buttons) restyled for
 * the Fokuslah design language: the trigger matches the Select pill, the popup
 * is the same frosted card, and every swatch uses a palette token. Built on the
 * existing Popover primitive so the palette ships no extra dependency.
 */
export function ColorPicker({
  value,
  onValueChange,
  options,
  className,
  disabled = false,
  ...props
}: ColorPickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-slot="color-picker-trigger"
          disabled={disabled}
          className={cn(
            'flex w-full items-center justify-between gap-2 rounded-control border border-black/10 bg-white/80 px-4 py-2.5 text-left text-sm text-ink outline-none transition focus:border-ink disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white',
            className,
          )}
          {...props}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={cn(
                'size-4 shrink-0 rounded-full border border-black/10 dark:border-white/20',
                selected?.swatchClassName ?? 'bg-mist dark:bg-white/10',
              )}
            />
            <span className="truncate">{selected?.label ?? value}</span>
          </span>
          <span
            aria-hidden="true"
            className={cn(ICONS['chevron-down'], 'size-4 shrink-0 opacity-60')}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-3">
        <div role="group" aria-label={props['aria-label']} className="grid grid-cols-4 gap-2">
          {options.map((option) => {
            const active = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                aria-label={option.label}
                aria-pressed={active}
                title={option.label}
                onClick={() => {
                  onValueChange(option.value);
                  setOpen(false);
                }}
                className={cn(
                  'grid aspect-square place-items-center rounded-tile border transition',
                  active
                    ? 'border-ink bg-black/5 dark:border-white dark:bg-white/10'
                    : 'border-transparent hover:bg-black/5 dark:hover:bg-white/10',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-6 rounded-full border border-black/10 dark:border-white/20',
                    option.swatchClassName,
                  )}
                />
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
