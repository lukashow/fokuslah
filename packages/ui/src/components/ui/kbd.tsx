'use client';

import * as React from 'react';

import { cn } from '@fokuslah/ui/lib/utils';

/**
 * shadcn/ui Kbd (new-york) restyled for the Fokuslah design language: a small
 * pill-shaped key cap on the glass surface of the focus scene. Use it to mark
 * keyboard hints (e.g. the session shortcut hint).
 */

function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'inline-flex h-5 min-w-5 select-none items-center justify-center rounded-control border border-black/10 bg-white/90 px-1.5 font-sans text-[10px] font-semibold tracking-wide text-ink shadow-[0_1px_0_rgba(0,0,0,0.08)] dark:border-white/15 dark:bg-white/10 dark:text-white dark:shadow-[0_1px_0_rgba(255,255,255,0.08)]',
        className,
      )}
      {...props}
    />
  );
}

export { Kbd };
