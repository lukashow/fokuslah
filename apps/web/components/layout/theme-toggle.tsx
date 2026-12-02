'use client';

import { useTranslations } from 'next-intl';
import { type Theme } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { getThemeStore, useIsDark } from '@/stores/theme';
import { useMeQuery, useUpdatePreferencesMutation } from '@/features/users';

/**
 * Dark mode toggle for the public landing header. Anonymous visitors only
 * change the local theme store (no preference document exists yet); signed-in
 * visitors persist the preference document (authoritative) and revert locally
 * when the request fails.
 */
export function ThemeToggle() {
  const t = useTranslations('shell');
  const me = useMeQuery();
  const update = useUpdatePreferencesMutation();
  const isDark = useIsDark();

  const toggleTheme = () => {
    const next: Theme = isDark ? 'LIGHT' : 'DARK';
    const store = getThemeStore();
    const previous = store.getState().theme;
    store.getState().setTheme(next);
    if (me.data)
      update.mutate({ theme: next }, { onError: () => store.getState().setTheme(previous) });
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={t('actions.toggleTheme')}
      aria-label={t('actions.toggleTheme')}
      aria-pressed={isDark}
      className="grid size-[42px] place-items-center rounded-control border border-black/10 bg-white/75 text-ink transition hover:bg-white focus-visible:outline-2 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
    >
      <Icon name={isDark ? 'sun' : 'moon'} className="size-4" />
    </button>
  );
}
