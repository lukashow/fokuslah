import { Skeleton } from '@/components/design/skeleton';

/**
 * Settings tab transition fallback: the sidebar stays mounted (layout), so
 * only the content area swaps to this skeleton while the next section's
 * server payload streams in.
 */
export default function Loading() {
  return (
    <div role="status" className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-48 w-full" />
      <span className="sr-only" />
    </div>
  );
}
