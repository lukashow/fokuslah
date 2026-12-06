'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { DashboardZones, Zone } from '@/components/motion/dashboard-motion';
import { Link, usePathname } from '@/i18n/navigation';

interface SettingsNavItem {
  href: string;
  /** Key relative to the `settings.nav` message namespace. */
  labelKey: 'general' | 'goals' | 'distractions' | 'devices' | 'ambience' | 'account';
  icon: Parameters<typeof Icon>[0]['name'];
}

/**
 * Primary sidebar for the settings sections. Kept in one place so the
 * sidebar and the pages underneath never drift apart.
 */
const SETTINGS_NAV: SettingsNavItem[] = [
  { href: APP_ROUTES.SETTINGS_PREFERENCES, labelKey: 'general', icon: 'settings' },
  { href: APP_ROUTES.SETTINGS_GOALS, labelKey: 'goals', icon: 'target' },
  { href: APP_ROUTES.SETTINGS_DISTRACTIONS, labelKey: 'distractions', icon: 'target-arrow' },
  { href: APP_ROUTES.SETTINGS_DEVICES, labelKey: 'devices', icon: 'device-mobile' },
  { href: APP_ROUTES.SETTINGS_AMBIENCE, labelKey: 'ambience', icon: 'music' },
  { href: APP_ROUTES.SETTINGS_ACCOUNT, labelKey: 'account', icon: 'user' },
];

/**
 * Settings chrome: the section sidebar on the left (General + the four
 * preference sections) and the page content beside it. Each section keeps its
 * own header inside the content area.
 */
export function SettingsShell({ children }: { children: ReactNode }) {
  const t = useTranslations('settings.nav');
  const current = usePathname();

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <aside
        aria-label={t('label')}
        className="design-scrollbar sticky top-6 flex shrink-0 flex-row flex-wrap gap-2 overflow-x-auto rounded-lg border border-black/5 bg-white/75 dark:border-white/10 dark:bg-white/5 lg:flex-col lg:overflow-visible p-1"
      >
        {SETTINGS_NAV.map((item) => {
          const active = current === item.href;
          const label = t(item.labelKey);
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-2 whitespace-nowrap rounded-lg p-3 text-sm font-medium transition-colors',
                active
                  ? 'bg-ink text-white shadow-sm'
                  : 'text-muted-foreground hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-white',
              )}
            >
              <Icon name={item.icon} className="size-4 shrink-0" />
              <span className="truncate">{label}</span>
            </Link>
          );
        })}
      </aside>

      <main className="min-w-0 flex-1">
        <DashboardZones key={current}>
          <Zone>{children}</Zone>
        </DashboardZones>
      </main>
    </div>
  );
}
