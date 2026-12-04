import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { cn } from '@fokuslah/ui/lib/utils';
import {
  pillButtonClasses,
  type PillButtonSize,
  type PillButtonVariant,
} from './pill-button';

export interface PillLinkProps {
  href: string;
  children: ReactNode;
  variant?: PillButtonVariant;
  size?: PillButtonSize;
  className?: string;
  /** Extra content rendered after the label (e.g. an icon or knob). */
  suffix?: ReactNode;
  /** Prefetch the route on viewport (default true for snappy navigation). */
  prefetch?: boolean;
}

/**
 * Locale-aware link styled by the shared pill recipe, so navigation
 * links look identical to `PillButton` across the landing surface
 * (hero, bento and CTA). The marketing dark mode uses the inverted
 * white pill; pass a custom className only for layout (margins).
 */
export function PillLink({
  href,
  children,
  variant = 'primary',
  size = 'md',
  className,
  suffix,
  prefetch = true,
}: PillLinkProps) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      className={pillButtonClasses({
        variant,
        size,
        className: cn('dark:bg-white dark:text-ink dark:hover:bg-white/85', className),
      })}
    >
      {children}
      {suffix}
    </Link>
  );
}
