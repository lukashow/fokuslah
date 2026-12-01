import type { HTMLAttributes } from 'react';
import { cn } from '@fokuslah/ui/lib/utils';

export type BadgeVariant = 'neutral' | 'lavender' | 'sky' | 'sage' | 'peach' | 'ink';

const VARIANTS: Record<BadgeVariant, string> = {
  neutral:
    'bg-white/60 text-ink dark:bg-white/10 dark:text-white',
  lavender: 'bg-lavender text-ink',
  sky: 'bg-sky text-ink',
  sage: 'bg-sage text-ink',
  peach: 'bg-peach text-ink',
  ink: 'bg-ink text-white',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

/** Small status/category pill used across the bento cards. */
export function Badge({ variant = 'neutral', className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-control px-2.5 py-0.5 text-[11px] font-semibold',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
