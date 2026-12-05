'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { cn } from '@fokuslah/ui/lib/utils';
import { usePathname } from '@/i18n/navigation';
import { useIsDark } from '@/stores/theme';
import { useUiStore } from '@/stores/ui';
import { AppHeader } from './app-header';
import { TabTour } from '@/features/dashboard-tour';

/**
 * Authenticated application chrome migrated from the supplied UI: a soft aura
 * background and the floating header. Page content stays inside `<main>` so
 * skip links and the existing page landmarks keep working. While an immersive
 * focus session runs the header slides away (the session page owns the full
 * scene); it returns on pause, end or navigation.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('shell');
  const isDark = useIsDark();
  const immersive = useUiStore((s) => s.immersive);
  const pathname = usePathname();
  // Onboarding is a focused canvas: the wizard draws its own minimal header.
  const focused = pathname === APP_ROUTES.ONBOARDING;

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
      <div className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-7">
        {/* While an immersive session runs the header fades out but keeps its
            space (opacity, not layout) so toggling fullscreen never shifts any
            page content. */}
        {focused ? null : (
          <div
            className={cn(
              'transition-opacity duration-500 ease-in-out',
              immersive ? 'pointer-events-none opacity-0' : 'opacity-100',
            )}
            aria-hidden={immersive}
            inert={immersive}
          >
            <AppHeader />
          </div>
        )}
        <main
          id="main-content"
          tabIndex={-1}
          data-tour="main"
          className="min-w-0 focus:outline-none"
        >
          {children}
        </main>
        <TabTour />
      </div>
    </div>
  );
}
