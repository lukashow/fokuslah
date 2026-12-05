'use client';

import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES, type Theme } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { BrandLogo } from '@/components/layout/brand-logo';
import { getThemeStore, useIsDark } from '@/stores/theme';
import { useLogoutMutation } from '@/features/auth';
import { useMeQuery, useUpdatePreferencesMutation } from '@/features/users';
import { APP_NAV, isNavActive } from './nav';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0] ?? '');
  return letters.join('').toUpperCase() || 'F';
}

/**
 * Top bar of the supplied design: a floating pill navigation, a theme toggle,
 * a notifications affordance and the account pill. Navigation targets are the
 * real app routes; the notifications panel is an honest empty state until the
 * notifications centre (M6-04) ships.
 */
export function AppHeader() {
  const t = useTranslations('shell');
  const pathname = usePathname();
  const router = useRouter();
  const me = useMeQuery();
  const logout = useLogoutMutation();
  const updatePreferences = useUpdatePreferencesMutation();

  const isDark = useIsDark();
  const displayName = me.data?.onboarding.displayNameRequired
    ? t('brand')
    : (me.data?.displayName ?? t('brand'));

  const toggleTheme = () => {
    const next: Theme = isDark ? 'LIGHT' : 'DARK';
    const store = getThemeStore();
    const previous = store.getState().theme;
    store.getState().setTheme(next);
    // The preference document is authoritative; revert locally when it fails.
    updatePreferences.mutate(
      { theme: next },
      { onError: () => store.getState().setTheme(previous) },
    );
  };

  return (
    <header className="mb-7 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <BrandLogo href={APP_ROUTES.DASHBOARD} name={t('brand')} size="sm" />
        <nav
          aria-label={t('nav.label')}
          data-tour="nav"
          className="design-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-control border border-black/5 bg-white/75 p-1.5 dark:border-white/10 dark:bg-white/5"
        >
          {APP_NAV.map((item) => {
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'whitespace-nowrap rounded-control px-3.5 py-2 text-xs font-medium transition-colors sm:px-4 sm:text-sm',
                  active
                    ? 'bg-ink text-white shadow-sm'
                    : 'text-muted-foreground hover:text-ink dark:hover:text-white',
                )}
              >
                {t(`nav.${item.labelKey}`)}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          title={t('actions.toggleTheme')}
          aria-label={t('actions.toggleTheme')}
          className="grid size-10 place-items-center rounded-control border border-black/5 bg-white/90 text-ink shadow-sm transition hover:bg-white dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
        >
          <Icon name={isDark ? 'sun' : 'moon'} className="size-4" />
        </button>

        <details className="group relative">
          <summary
            aria-label={t('actions.notifications')}
            className="grid size-10 list-none place-items-center rounded-control border border-black/5 bg-white/90 text-ink shadow-sm transition hover:bg-white dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15 [&::-webkit-details-marker]:hidden"
          >
            <Icon name="bell" className="size-4" />
          </summary>
          <div className="absolute right-0 z-20 mt-2 w-56 rounded-tile border border-black/5 bg-white p-4 text-sm text-ink shadow-xl dark:border-white/10 dark:bg-[#1d1e24] dark:text-white">
            <p className="font-medium">{t('actions.notifications')}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t('actions.noNotifications')}</p>
          </div>
        </details>

        <div className="flex items-center gap-1.5 rounded-control border border-black/5 bg-white/90 py-1 pl-1.5 pr-1 shadow-sm dark:border-white/10 dark:bg-white/10">
          <Link
            href={APP_ROUTES.SETTINGS_PREFERENCES}
            prefetch
            aria-label={`${initialsOf(displayName)} · ${t('actions.accountSettings')}`}
            className="grid size-8 place-items-center rounded-control bg-lavender text-xs font-semibold text-ink"
          >
            {initialsOf(displayName)}
          </Link>
          <button
            type="button"
            onClick={() => {
              logout.mutate(undefined, { onSettled: () => router.push(APP_ROUTES.LOGIN) });
            }}
            disabled={logout.isPending}
            aria-label={t('actions.signOut')}
            title={t('actions.signOut')}
            className="grid size-8 place-items-center rounded-control text-muted-foreground transition hover:bg-black/5 hover:text-ink disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <Icon name="logout" className="size-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
