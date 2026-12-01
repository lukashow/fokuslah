'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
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
      <p role="status" aria-live="polite" className="p-6 text-sm opacity-70">
        {t('restoring')}
      </p>
    );
  }
  return <>{children}</>;
}
