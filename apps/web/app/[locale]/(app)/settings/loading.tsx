import { Skeleton } from '@/components/design/skeleton';

/**
 * Settings tab transition fallback: keeps the sidebar layout stable (sidebar
 * rail of skeleton tabs + content card) so switching sections swaps content
 * instantly instead of freezing on the old page.
 */
export default function Loading() {
  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start" aria-hidden="true">
      <div className="flex shrink-0 flex-row flex-wrap gap-2 rounded-lg border border-black/5 bg-white/75 p-1 dark:border-white/10 dark:bg-white/5 lg:flex-col">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-40 rounded-lg" />
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    </div>
  );
}
