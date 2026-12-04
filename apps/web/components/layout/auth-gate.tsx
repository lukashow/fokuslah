'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Skeleton } from '@/components/design/skeleton';
import { useAuthStore } from '@/providers/auth-provider';

/**
 * Minimal gate for authenticated pages (frontend.md §8): page content renders only
 * after the boot-time session restore has settled, so the first request carries the
 * restored access token. The redirects described in §8 are not implemented here yet.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const t = useTranslations('shell');
  const ready = useAuthStore(({ restored, session }) => restored || session !== null);
  if (!ready) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={t('restoring')}
        className="flex flex-col gap-5"
      >
        {/* Page skeleton: header line + heading + two body rows + card grid. */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="h-10 w-40 rounded-lg" />
        </div>
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-64 rounded-lg lg:col-span-4" />
          <Skeleton className="h-64 rounded-lg lg:col-span-8" />
          <Skeleton className="h-56 rounded-lg lg:col-span-5" />
          <Skeleton className="h-56 rounded-lg lg:col-span-4" />
          <Skeleton className="h-56 rounded-lg lg:col-span-3" />
          <Skeleton className="h-40 rounded-lg lg:col-span-12" />
        </div>
        <span className="sr-only">{t('restoring')}</span>
      </div>
    );
  }
  return <>{children}</>;
}
