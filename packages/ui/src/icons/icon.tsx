import * as React from 'react';
import { cn } from '@fokuslah/ui/lib/utils';
import { ICONS, type IconName } from './registry';

export interface IconProps extends Omit<
  React.HTMLAttributes<HTMLSpanElement>,
  'children' | 'role' | 'aria-label' | 'aria-hidden'
> {
  name: IconName;
  /** Accessible name. Omit for decorative icons (they get aria-hidden). */
  label?: string;
}

/**
 * Renders a Tabler icon through the offline registry (ADR 0019).
 * The icon is decorative unless `label` is provided.
 */
export function Icon({ name, label, className, ...props }: IconProps) {
  return (
    <span
      data-icon={name}
      className={cn('inline-block size-5 shrink-0', ICONS[name], className)}
      {...props}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
