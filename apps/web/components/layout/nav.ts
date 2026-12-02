import { APP_ROUTES } from '@fokuslah/shared';
import type { IconName } from '@fokuslah/ui';

export interface AppNavItem {
  href: string;
  /** Key relative to the `shell.nav` message namespace. */
  labelKey:
    'dashboard' | 'focus' | 'tasks' | 'habits' | 'calendar' | 'analytics' | 'history' | 'settings';
  icon: IconName;
}

/**
 * Primary navigation for the authenticated shell. Kept in one place so the
 * header pill and the sidebar rail never drift apart.
 */
export const APP_NAV: AppNavItem[] = [
  { href: APP_ROUTES.DASHBOARD, labelKey: 'dashboard', icon: 'dashboard' },
  { href: APP_ROUTES.FOCUS, labelKey: 'focus', icon: 'player-play' },
  { href: APP_ROUTES.TASKS, labelKey: 'tasks', icon: 'list-check' },
  { href: APP_ROUTES.HABITS, labelKey: 'habits', icon: 'flame' },
  { href: APP_ROUTES.CALENDAR, labelKey: 'calendar', icon: 'calendar' },
  { href: APP_ROUTES.ANALYTICS, labelKey: 'analytics', icon: 'chart-line' },
  { href: APP_ROUTES.HISTORY, labelKey: 'history', icon: 'clock' },
  { href: APP_ROUTES.SETTINGS_PREFERENCES, labelKey: 'settings', icon: 'settings' },
];

export function isNavActive(pathname: string, href: string): boolean {
  if (href === APP_ROUTES.DASHBOARD) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
