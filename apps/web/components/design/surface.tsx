import type { HTMLAttributes } from 'react';
import { cn } from '@fokuslah/ui/lib/utils';

export type SurfaceVariant = 'glass' | 'lavender' | 'sky' | 'sage' | 'peach' | 'plain';

const VARIANTS: Record<SurfaceVariant, string> = {
  // Default floating card from the supplied UI: frosted light, deep neutral in dark mode.
  glass:
    'border border-white/80 bg-white/90 text-ink shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md ' +
    'dark:border-white/10 dark:bg-[#1d1e24]/90 dark:text-white dark:shadow-xl',
  lavender: 'border-transparent bg-lavender text-ink',
  sky: 'border-transparent bg-sky text-ink',
  sage: 'border-transparent bg-sage text-ink',
  peach: 'border-transparent bg-peach text-ink',
  plain:
    'border border-black/5 bg-white text-ink dark:border-white/10 dark:bg-white/5 dark:text-white',
};

export interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  variant?: SurfaceVariant;
  /** `card` is the default 28px bento tile; `panel` is the larger settings shell. */
  radius?: 'card' | 'panel' | 'tile';
}

/**
 * The base card of the supplied design system. Feature code should compose this
 * instead of repeating glass/background/shadow utility strings.
 */
export function Surface({
  variant = 'glass',
  radius = 'card',
  className,
  children,
  ...props
}: SurfaceProps) {
  return (
    <div
      className={cn(
        'p-6 transition-colors',
        radius === 'panel' && 'rounded-panel',
        radius === 'card' && 'rounded-card',
        radius === 'tile' && 'rounded-tile',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
