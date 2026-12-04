'use client';

import type { ReactNode } from 'react';
import { cn } from '@fokuslah/ui/lib/utils';

/**
 * A radio list row in the design language: a round control on the left that
 * fills with a centered dot when selected (mirroring the design checkbox),
 * a wrapping label top-aligned with the control, and trailing content on
 * the right. Used for exclusive choices (e.g. web strategy).
 */
export function RadioItem({
  name,
  value,
  checked,
  onChange,
  label,
  children,
  className,
  disabled,
  'aria-describedby': ariaDescribedby,
}: {
  /** Radio group name (the exclusive group key). */
  name: string;
  /** This option's value. */
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  label: ReactNode;
  children?: ReactNode;
  className?: string;
  disabled?: boolean;
  'aria-describedby'?: string;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 px-4 py-3.5 transition-colors hover:bg-black/[0.02] disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/[0.04]',
        className,
      )}
    >
      <span
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-ink/30 transition-colors dark:border-white/40"
        aria-hidden="true"
      >
        <span
          className={cn(
            'size-2.5 rounded-full bg-ink transition-opacity dark:bg-white',
            checked ? 'opacity-100' : 'opacity-0',
          )}
        />
      </span>
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        aria-describedby={ariaDescribedby}
        onChange={() => onChange(value)}
        className="sr-only"
      />
      <span className="min-w-0 flex-1 text-sm font-medium text-ink dark:text-white">{label}</span>
      {children}
    </label>
  );
}
