import { cn } from '@fokuslah/ui/lib/utils';

/** Shared pulse-skeleton block used for loading states across the dashboard. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg bg-black/10 dark:bg-white/10', className)}
    />
  );
}

/**
 * Skeleton for a horizontal list row (icon/label/value), repeated `count`
 * times inside an accessible "loading" container.
 */
export function SkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <div role="status" className="flex flex-col gap-1">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Skeleton className="size-4 shrink-0" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-12 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/**
 * Full-page skeleton shown while a page's data (or the session restore)
 * loads: heading + body line + card grid, mirroring the dashboard layout.
 */
export function PageSkeleton({ label }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-64 lg:col-span-4" />
        <Skeleton className="h-64 lg:col-span-8" />
        <Skeleton className="h-48 lg:col-span-12" />
      </div>
      {label ? <span className="sr-only">{label}</span> : null}
    </div>
  );
}
