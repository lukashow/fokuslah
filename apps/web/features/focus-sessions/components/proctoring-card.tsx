'use client';

import type { Ref } from 'react';
import { Icon, type IconName } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';

/**
 * One proctoring method in the Focus Proctoring grid: title on top, a single
 * method icon in the middle and a ready/not-ready status line at the bottom.
 * Activating the card runs the method's setup flow when it is not ready yet,
 * otherwise it toggles whether the method is part of the session. A method
 * that needs its own setup (camera calibration, extension/phone reconnection)
 * also exposes a small secondary action inside the card.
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
  toggle = true,
  size,
  buttonRef,
  onActivate,
  action,
}: {
  icon: IconName;
  title: string;
  /** "Shared", "Not calibrated yet", … — always paired with the ready flag. */
  status: string;
  ready: boolean;
  selected: boolean;
  toggle?: boolean;
  /** Square edge in px, from the panel's measurement of the widest card. */
  size?: number;
  buttonRef?: Ref<HTMLButtonElement>;
  onActivate: () => void;
  /** Optional small setup action rendered inside the card. */
  action?: { label: string; icon?: IconName; onClick: () => void };
}) {
  return (
    <li className="relative flex w-fit items-start">
      <button
        ref={buttonRef}
        type="button"
        aria-pressed={toggle ? selected : undefined}
        onClick={onActivate}
        style={size ? { width: size, height: size } : undefined}
        className={cn(
          'flex aspect-square w-fit flex-col items-center justify-center gap-2 rounded-tile border p-2 text-center transition-colors',
          selected
            ? 'border-ink bg-ink text-white dark:border-white dark:bg-white dark:text-ink'
            : 'border-black/10 bg-black/[0.02] hover:border-black/25 hover:bg-black/[0.04] dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/25 dark:hover:bg-white/[0.06]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:focus-visible:ring-white/60',
        )}
      >
        <span
          className={cn(
            'whitespace-nowrap text-sm font-medium',
            selected ? 'text-white dark:text-ink' : 'text-ink dark:text-white',
          )}
        >
          {title}
        </span>
        <Icon
          name={icon}
          className={cn(
            'size-8',
            selected ? 'text-white dark:text-ink' : 'text-ink/60 dark:text-white/60',
          )}
        />
        <span
          className={cn(
            'inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-xs font-medium',
            selected
              ? ready
                ? 'text-emerald-300 dark:text-emerald-700'
                : 'text-red-300 dark:text-red-700'
              : ready
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400',
          )}
        >
          <Icon name={ready ? 'circle-check' : 'circle-x'} className="size-4 shrink-0" />
          <span>{status}</span>
        </span>
      </button>
      {action ? (
        <button
          type="button"
          aria-label={action.label}
          title={action.label}
          onClick={action.onClick}
          className={cn(
            'absolute right-1.5 top-1.5 z-10 grid size-7 place-items-center rounded-full border shadow-sm transition',
            selected
              ? 'border-white/30 bg-white/15 text-white hover:bg-white/25 dark:border-ink/20 dark:bg-ink/10 dark:text-ink dark:hover:bg-ink/20'
              : 'border-black/10 bg-white/80 text-ink hover:bg-white dark:border-white/15 dark:bg-[#1d1e24]/80 dark:text-white dark:hover:bg-[#1d1e24]',
          )}
        >
          <Icon name={action.icon ?? 'refresh'} className="size-3.5" />
        </button>
      ) : null}
    </li>
  );
}
