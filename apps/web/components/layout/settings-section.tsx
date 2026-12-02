'use client';

import type { ReactNode } from 'react';
import { cn } from '@fokuslah/ui/lib/utils';

/**
 * Unified settings section chrome: the General tab's heading design (large
 * light-weight title + muted description) applied to every settings section,
 * with one consistent width and left alignment.
 */
export function SettingsSection({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex w-full max-w-3xl flex-col gap-5', className)}>
      <header>
        <h1 className="mt-1 text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{description}</p>
        ) : null}
      </header>
      {children}
    </div>
  );
}
