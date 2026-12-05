import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@fokuslah/ui/lib/utils';

export type PillButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'sage' | 'danger';
export type PillButtonSize = 'sm' | 'md' | 'lg';

const SIZES: Record<PillButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-6 py-3.5 text-base',
};

const VARIANTS: Record<PillButtonVariant, string> = {
  primary:
    'bg-ink text-white shadow-sm hover:bg-ink/85 dark:bg-white dark:text-ink dark:hover:bg-white/90',
  secondary:
    'bg-[#f5f5f7] text-ink hover:bg-[#eaeaef] dark:bg-white/10 dark:text-white dark:hover:bg-white/15',
  outline:
    'border border-black/15 bg-transparent text-ink hover:bg-black/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10',
  ghost: 'bg-transparent text-ink hover:bg-black/5 dark:text-white dark:hover:bg-white/10',
  sage: 'bg-sage text-ink hover:brightness-95',
  danger: 'bg-[#b42318] text-white hover:bg-[#912018]',
};

/** Shared class recipe so links and buttons stay visually identical. */
export function pillButtonClasses({
  variant = 'primary',
  size = 'md',
  surface,
  className,
}: {
  variant?: PillButtonVariant;
  size?: PillButtonSize;
  surface?: 'light';
  className?: string;
} = {}) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-control font-medium transition-all duration-200',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
    'disabled:pointer-events-none disabled:opacity-50',
    SIZES[size],
    VARIANTS[variant],
    variant === 'primary' &&
      surface === 'light' &&
      'dark:bg-ink dark:text-white dark:hover:bg-ink/85',
    className,
  );
}

export interface PillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: PillButtonVariant;
  size?: PillButtonSize;
}

export const PillButton = forwardRef<HTMLButtonElement, PillButtonProps>(function PillButton(
  { variant = 'primary', size = 'md', className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={pillButtonClasses({ variant, size, className })}
      {...props}
    />
  );
});
