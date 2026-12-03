'use client';

import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '@fokuslah/ui/lib/utils';

/**
 * shadcn/ui Popover (new-york) restyled for the Fokuslah design language:
 * the content is the frosted glass card used by Select and the trigger is
 * unstyled (ADR 0019 icon rules apply to whatever the trigger renders).
 */

function Popover({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverContent({
  className,
  align = 'center',
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        className={cn(
          'z-50 max-h-(--radix-popover-content-available-height) w-72 origin-(--radix-popover-content-transform-origin) overflow-y-auto rounded-lg border border-black/5 bg-white/95 text-ink shadow-[0_12px_40px_rgb(0_0_0/0.12)] backdrop-blur-md outline-none dark:border-white/10 dark:bg-[#1d1e24]/95 dark:text-white dark:shadow-[0_12px_40px_rgb(0_0_0/0.5)]',
          className,
        )}
        align={align}
        sideOffset={sideOffset}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

function PopoverClose({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Close>) {
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />;
}

function PopoverArrow({
  className,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Arrow>) {
  return (
    <PopoverPrimitive.Arrow
      data-slot="popover-arrow"
      className={cn('z-50 fill-white/95 dark:fill-[#1d1e24]', className)}
      {...props}
    />
  );
}

export { Popover, PopoverArrow, PopoverClose, PopoverContent, PopoverTrigger };
