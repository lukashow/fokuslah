'use client';

import * as React from 'react';

import { cn } from '@fokuslah/ui/lib/utils';

/**
 * shadcn/ui Input (new-york) restyled for the Fokuslah design language:
 * the same look as the former hand-rolled single-line text inputs —
 * `rounded-control` pill, white/80 surface, ink text, ink focus border.
 * A `variant` covers the two control shapes in use: the default pill and
 * the compact inset control (time/number chips inside rows and fieldsets).
 */

const inputVariants = {
  pill: 'rounded-control px-4 py-2.5 text-sm',
  compact: 'rounded-control px-2 py-1.5 text-sm',
} as const;

export type InputVariant = keyof typeof inputVariants;

function Input({
  className,
  variant = 'pill',
  type = 'text',
  ...props
}: React.ComponentProps<'input'> & { variant?: InputVariant }) {
  // React 19: `ref` arrives as a regular prop and spreads onto the input.
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'min-w-0 w-full border border-black/10 bg-white/80 text-ink outline-none transition placeholder:text-muted-foreground focus:border-ink disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white',
        inputVariants[variant],
        className,
      )}
      {...props}
    />
  );
}

export { Input };
