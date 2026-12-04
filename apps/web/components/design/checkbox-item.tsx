'use client';

import type { ReactNode } from 'react';
import { Checkbox } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';

interface CheckboxRowProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Primary text, wrapping on overflow (never truncated). */
  label: ReactNode;
  /** Trailing content (badges, meta, actions) on the right. */
  children?: ReactNode;
  className?: string;
  disabled?: boolean;
  /** Accessible name for the checkbox control itself. */
  ariaLabel?: string;
  /** Passed through to the checkbox control. */
  'aria-describedby'?: string;
}

/**
 * A checkbox list row: round primary Checkbox on the left, a wrapping label
 * top-aligned with the checkbox, and trailing content on the right. The label
 * keeps its normal appearance when checked; use `TodoCheckboxItem` for the
 * todo behavior (strikethrough + muting).
 */
export function CheckboxItem({
  id,
  checked,
  onCheckedChange,
  label,
  children,
  className,
  disabled,
  ariaLabel,
  'aria-describedby': ariaDescribedby,
}: CheckboxRowProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 px-4 py-2 rounded-lg transition-colors hover:bg-black/2 dark:hover:bg-white/4',
        className,
      )}
    >
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedby}
        className="mt-0.5"
      />
      <span className="min-w-0 flex-1 text-sm font-medium text-ink dark:text-white">{label}</span>
      {children}
    </div>
  );
}

/**
 * Todo variant of `CheckboxItem`: the label is struck through and muted once
 * checked (a completed item). Same wrapping and top alignment behavior.
 */
export function TodoCheckboxItem({
  label,
  checked,
  className,
  ...props
}: CheckboxRowProps) {
  return (
    <CheckboxItem {...props} checked={checked} className={className} label={
      <span
        className={cn(
          checked && 'text-muted-foreground line-through dark:text-muted-foreground',
        )}
      >
        {label}
      </span>
    } />
  );
}
