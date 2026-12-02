'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { Theme } from '@fokuslah/shared';
import { usePathname, useRouter } from '@/i18n/navigation';
import { getThemeStore } from '@/stores/theme';
import { PillButton, Surface } from '@/components/design';
import { PushSettings } from '@/features/notifications';
import { usePreferencesQuery, useUpdatePreferencesMutation } from './hooks';

const THEMES: Theme[] = ['LIGHT', 'DARK', 'SYSTEM'];
const LOCALES = ['en', 'ms', 'zh-CN'] as const;
const WEEKDAYS = ['MONDAY', 'SUNDAY'] as const;

const controlClass =
  'rounded-control border border-black/10 bg-white/80 px-4 py-2.5 text-sm text-ink outline-none transition focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white';

export function PreferencesForm() {
  const t = useTranslations('settings.preferences');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const preferences = usePreferencesQuery();
  const update = useUpdatePreferencesMutation();
  const [timezone, setTimezone] = useState<string | null>(null);
  const themeStore = getThemeStore();

  // The preference document owns the theme; the provider (and every tab) follows it.
  useEffect(() => {
    if (preferences.data) themeStore.getState().setTheme(preferences.data.theme);
  }, [preferences.data, themeStore]);

  if (preferences.isLoading) return <p className="text-sm text-muted-foreground">{t('loading')}</p>;
  if (preferences.isError || !preferences.data) {
    return <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>;
  }
  const current = preferences.data;
  const timezoneValue = timezone ?? current.timezone;

  const applyTheme = (theme: Theme) => {
    const previous = current.theme;
    themeStore.getState().setTheme(theme);
    update.mutate({ theme }, { onError: () => themeStore.getState().setTheme(previous) });
  };

  return (
    <div className="flex w-full max-w-3xl flex-col gap-5">
      <header>
        <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {t('title')}
        </h1>
        <p className="text-xs text-muted-foreground sm:text-sm">{t('body')}</p>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Surface className="flex flex-col gap-4">
          <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
            {t('appearance')}
          </h2>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            {t('theme.label')}
            <select
              aria-label={t('theme.label')}
              className={controlClass}
              value={current.theme}
              onChange={(event) => applyTheme(event.target.value as Theme)}
              disabled={update.isPending}
            >
              {THEMES.map((theme) => (
                <option key={theme} value={theme}>
                  {t(`theme.${theme}`)}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground" data-testid="theme-value">
              {current.theme}
            </span>
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            {t('language.label')}
            <select
              aria-label={t('language.label')}
              className={controlClass}
              value={locale}
              onChange={(event) => {
                const next = event.target.value as (typeof LOCALES)[number];
                update.mutate(
                  { locale: next },
                  { onSuccess: () => router.replace(pathname, { locale: next }) },
                );
              }}
              disabled={update.isPending}
            >
              {LOCALES.map((value) => (
                <option key={value} value={value}>
                  {t(`language.${value === 'zh-CN' ? 'zhCN' : value}`)}
                </option>
              ))}
            </select>
          </label>
        </Surface>

        <Surface className="flex flex-col gap-4">
          <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
            {t('calendar')}
          </h2>

          <form
            className="flex flex-col gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              update.mutate({ timezone: timezoneValue });
            }}
          >
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              {t('timezone.label')}
              <input
                aria-label={t('timezone.label')}
                className={controlClass}
                value={timezoneValue}
                onChange={(event) => setTimezone(event.target.value)}
                list="timezone-options"
              />
            </label>
            <datalist id="timezone-options">
              {Intl.supportedValuesOf('timeZone').map((zone) => (
                <option key={zone} value={zone} />
              ))}
            </datalist>
            <span className="text-xs text-muted-foreground" data-testid="timezone-value">
              {current.timezone}
            </span>
            <PillButton type="submit" size="sm" className="mt-2 w-fit" disabled={update.isPending}>
              {t('save')}
            </PillButton>
          </form>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            {t('weekStart.label')}
            <select
              aria-label={t('weekStart.label')}
              className={controlClass}
              value={current.weekStartsOn}
              onChange={(event) =>
                update.mutate({ weekStartsOn: event.target.value as (typeof WEEKDAYS)[number] })
              }
              disabled={update.isPending}
            >
              {WEEKDAYS.map((day) => (
                <option key={day} value={day}>
                  {t(`weekStart.${day}`)}
                </option>
              ))}
            </select>
          </label>
        </Surface>
      </div>

      <PushSettings />

      {update.isError ? (
        <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>
      ) : null}
      <p className="sr-only">{locale}</p>
    </div>
  );
}
