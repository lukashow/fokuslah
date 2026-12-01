'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { APP_ROUTES, type Theme } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { getThemeStore, useTheme } from '@/stores/theme';

/** Brand, home link and theme switch above the auth forms. */
export function AuthTopBar() {
  const t = useTranslations('shell');
  const theme = useTheme();
  const isDark = theme === 'DARK';

  const toggleTheme = () => {
    const next: Theme = isDark ? 'LIGHT' : 'DARK';
    // Auth pages have no preference document yet; the local theme store is enough.
    getThemeStore().getState().setTheme(next);
  };

  return (
    <div className="flex items-center justify-between gap-4">
      <Link
        href={APP_ROUTES.HOME}
        aria-label={t('brand')}
        className="flex items-center gap-2 rounded-control text-sm font-semibold tracking-tight text-ink dark:text-white"
      >
        <span className="grid size-8 place-items-center rounded-tile bg-ink text-white dark:bg-white dark:text-ink">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="4" y="4" width="5" height="5" rx="1" />
            <rect x="11" y="4" width="5" height="5" rx="1" />
            <rect x="4" y="11" width="5" height="5" rx="1" />
            <rect x="11" y="11" width="5" height="5" rx="1" />
            <rect x="15" y="15" width="5" height="5" rx="1" />
          </svg>
        </span>
        {t('brand')}
      </Link>
      <button
        type="button"
        onClick={toggleTheme}
        title={t('actions.toggleTheme')}
        aria-label={t('actions.toggleTheme')}
        className="grid size-9 place-items-center rounded-tile border border-black/15 text-ink transition hover:bg-black/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
      >
        <Icon name={isDark ? 'sun' : 'moon'} className="size-4" />
      </button>
    </div>
  );
}
