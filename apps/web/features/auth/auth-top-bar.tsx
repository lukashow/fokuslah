'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES, type Theme } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { BrandLogo } from '@/components/layout/brand-logo';
import { rebaseAuthNext } from '@/lib/firebase-auth-boundary';
import { LocaleMenu } from '@/components/layout/locale-menu';
import { getThemeStore, useIsDark } from '@/stores/theme';
import { saveAuthAppearance } from './auth-appearance';

function AuthLocaleMenu() {
  const search = useSearchParams();
  return (
    <LocaleMenu
      compact
      queryForLocale={(locale) => {
        const params = new URLSearchParams(search.toString());
        for (const key of ['oobCode', 'apiKey', 'continueUrl', 'mode', 'lang']) params.delete(key);
        const next = rebaseAuthNext(params.get('next'), locale);
        if (next) params.set('next', next);
        else params.delete('next');
        return params.toString();
      }}
    />
  );
}

/** Brand, home link and appearance controls above the auth forms. */
export function AuthTopBar({ persistAppearance = false }: { persistAppearance?: boolean }) {
  const t = useTranslations('shell');
  const isDark = useIsDark();

  const toggleTheme = () => {
    const next: Theme = isDark ? 'LIGHT' : 'DARK';
    if (persistAppearance) saveAuthAppearance(next);
    getThemeStore().getState().setTheme(next);
  };

  return (
    <div className="flex items-center justify-between gap-4">
      <BrandLogo href={APP_ROUTES.HOME} name={t('brand')} size="sm" />
      <div className="flex items-center gap-2">
        <Suspense fallback={null}>
          <AuthLocaleMenu />
        </Suspense>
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
    </div>
  );
}
