'use client';

import type { ReactNode } from 'react';
import { Checkbox } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';

/**
 * A checkbox list row: round primary Checkbox on the left, label (or any
 * content) that is struck through and muted when checked, and trailing
 * content on the right. Taller than the former bare rows for comfortable
 * touch targets.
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
}: {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Primary text; struck through and muted when checked. */
  label: ReactNode;
  /** Trailing content (badges, meta, actions) on the right. */
  children?: ReactNode;
  className?: string;
  disabled?: boolean;
  /** Accessible name for the checkbox control itself. */
  ariaLabel?: string;
  /** Passed through to the checkbox control. */
  'aria-describedby'?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.04]',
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
      <span
        className={cn(
          'min-w-0 flex-1 text-sm font-medium text-ink dark:text-white',
          checked && 'text-muted-foreground line-through dark:text-muted-foreground',
        )}
      >
        {label}
      </span>
      {children}
    </div>
  );
}
