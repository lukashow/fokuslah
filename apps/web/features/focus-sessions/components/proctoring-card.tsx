'use client';

import type { Ref } from 'react';
import { Icon, type IconName } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';

/**
 * One proctoring method in the Focus Proctoring grid: title on top, a single
 * method icon in the middle and a ready/not-ready status line at the bottom.
 * Activating the card runs the method's setup flow when it is not ready yet,
 * otherwise it toggles whether the method is part of the session.
 *
 * The panel measures the natural width of every card and passes the largest
 * back as `size`, so all cards share the square footprint of the widest one.
 */
export function ProctoringCard({
  icon,
  title,
  status,
  ready,
  selected,
  size,
  buttonRef,
  onActivate,
}: {
  icon: IconName;
  title: string;
  /** "Shared", "Not calibrated yet", … — always paired with the ready flag. */
  status: string;
  ready: boolean;
  selected: boolean;
  /** Square edge in px, from the panel's measurement of the widest card. */
  size?: number;
  buttonRef?: Ref<HTMLButtonElement>;
  onActivate: () => void;
}) {
  return (
    <li className="flex w-fit items-start">
      <button
        ref={buttonRef}
        type="button"
        aria-pressed={selected}
        onClick={onActivate}
        style={size ? { width: size, height: size } : undefined}
        className={cn(
          'flex aspect-square w-fit flex-col items-center justify-center gap-2 rounded-tile border p-2 text-center transition-colors',
          'border-black/10 bg-black/[0.02] hover:border-black/25 hover:bg-black/[0.04]',
          'dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/25 dark:hover:bg-white/[0.06]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:focus-visible:ring-white/60',
          selected &&
            'border-lavender bg-lavender text-ink hover:border-lavender hover:bg-lavender dark:border-lavender/40 dark:bg-lavender/20 dark:text-white dark:hover:border-lavender/50 dark:hover:bg-lavender/25',
        )}
      >
        <span className="whitespace-nowrap text-sm font-medium text-ink dark:text-white">
          {title}
        </span>
        <Icon
          name={icon}
          className={cn(
            'size-8',
            selected ? 'text-ink dark:text-white' : 'text-ink/60 dark:text-white/60',
          )}
        />
        <span
          className={cn(
            'inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-xs font-medium',
            ready ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400',
          )}
        >
          <Icon name={ready ? 'circle-check' : 'circle-x'} className="size-4 shrink-0" />
          <span>{status}</span>
        </span>
      </button>
    </li>
  );
}
