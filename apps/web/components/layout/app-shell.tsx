'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@fokuslah/ui/lib/utils';
import { useIsDark } from '@/stores/theme';
import { AppHeader } from './app-header';
import { SidebarRail } from './sidebar-rail';

/**
 * Authenticated application chrome migrated from the supplied UI: a soft aura
 * background, the floating header and the icon rail. Page content stays inside
 * `<main>` so skip links and the existing page landmarks keep working.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('shell');
  const isDark = useIsDark();

  return (
    <div
      className={cn(
        'design-scrollbar isolate min-h-dvh text-ink transition-colors duration-300',
        isDark ? 'bg-aura-dark text-white' : 'bg-aura-light',
      )}
    >
      <a
        href="#main-content"
        className="sr-only rounded-control bg-white p-3 text-ink focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:outline-2"
      >
        {t('skip')}
      </a>
      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-7">
        <AppHeader />
        <div className="flex items-start gap-5">
          <SidebarRail />
          <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
