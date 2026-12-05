'use client';

import * as React from 'react';
import { cn } from '@fokuslah/ui/lib/utils';
import { Input } from './input';

/** The scheduling grid shared by availability, fixed and flexible windows. */
const DEFAULT_STEP_MINUTES = 15;
const DAY_MINUTES = 24 * 60;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Snap a `HH:MM` value onto the 15-minute scheduling grid (BR-CAL-01). The
 * native control already steps by `step`, but browsers let the user type any
 * minute; rounding here keeps every emitted value valid for
 * `CalendarLocalTimeSchema`.
 */
export function toGridTime(value: string, stepMinutes: number = DEFAULT_STEP_MINUTES): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return value;
  const total = Number(match[1]) * 60 + Number(match[2]);
  const snapped = (Math.round(total / stepMinutes) * stepMinutes) % DAY_MINUTES;
  return `${pad(Math.floor(snapped / 60))}:${pad(snapped % 60)}`;
}

export interface TimePickerProps {
  value: string;
  onValueChange: (value: string) => void;
  /** Grid granularity in minutes; defaults to 15. */
  stepMinutes?: number;
  invalid?: boolean;
  className?: string;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'data-testid'?: string;
}

/**
 * shadcn/ui time picker (the native `<Input type="time">` composition from the
 * Date Picker docs) restyled for the Fokuslah design language: the compact
 * inset control used by the calendar setup rows, with the value snapped to the
 * project's 15-minute grid. `invalid` paints the conflict border.
 */
export function TimePicker({
  value,
  onValueChange,
  stepMinutes = DEFAULT_STEP_MINUTES,
  invalid = false,
  className,
  ...props
}: TimePickerProps) {
  return (
    <Input
      type="time"
      variant="compact"
      value={value}
      step={stepMinutes * 60}
      aria-invalid={invalid || undefined}
      className={cn(
        'w-[7.25rem] tabular-nums',
        invalid &&
          'border-red-500 focus:border-red-500 dark:border-red-500 dark:focus:border-red-500',
        className,
      )}
      onChange={(event) => onValueChange(toGridTime(event.target.value, stepMinutes))}
      {...props}
    />
  );
}

export { DEFAULT_STEP_MINUTES as TIME_PICKER_STEP_MINUTES };
