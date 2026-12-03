'use client';

import * as React from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';

import { cn } from '@fokuslah/ui/lib/utils';
import { ICONS } from '../../icons/registry';

/**
 * shadcn/ui Checkbox (new-york) restyled for the Fokuslah design language:
 * a round (circle) tickbox in the primary ink color instead of the shadcn
 * square. Unchecked it is a transparent surface with a border; checked it
 * fills with the primary color and shows a tick in the center.
 */

function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer size-5 shrink-0 select-none rounded-full border border-ink/30 bg-transparent text-transparent outline-none transition-colors focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/40 dark:text-transparent dark:focus-visible:border-white dark:focus-visible:ring-white/20',
        'grid place-items-center',
        'cursor-pointer',
        'data-[state=checked]:border-ink data-[state=checked]:bg-ink data-[state=checked]:text-white dark:data-[state=checked]:border-white dark:data-[state=checked]:bg-white dark:data-[state=checked]:text-ink',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="flex items-center justify-center text-current"
      >
        <span aria-hidden="true" className={cn(ICONS.check, 'size-3.5')} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
