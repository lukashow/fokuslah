'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { Theme } from '@fokuslah/shared';
import { usePathname, useRouter } from '@/i18n/navigation';
import { getThemeStore } from '@/stores/theme';
import { usePreferencesQuery, useUpdatePreferencesMutation } from './hooks';

const THEMES: Theme[] = ['LIGHT', 'DARK', 'SYSTEM'];
const LOCALES = ['en', 'ms', 'zh-CN'] as const;
const WEEKDAYS = ['MONDAY', 'SUNDAY'] as const;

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

  if (preferences.isLoading) return <p className="text-sm text-slate-600">{t('loading')}</p>;
  if (preferences.isError || !preferences.data) {
    return <p className="text-sm text-red-700">{t('error')}</p>;
  }
  const current = preferences.data;
  const timezoneValue = timezone ?? current.timezone;

  const applyTheme = (theme: Theme) => {
    const previous = current.theme;
    themeStore.getState().setTheme(theme);
    update.mutate({ theme }, { onError: () => themeStore.getState().setTheme(previous) });
  };

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">{t('title')}</h1>
        <p className="text-sm text-slate-600">{t('body')}</p>
      </header>

      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        {t('theme.label')}
        <select
          aria-label={t('theme.label')}
          className="rounded-md border px-3 py-2"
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
        <span className="text-xs text-slate-500" data-testid="theme-value">
          {current.theme}
        </span>
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        {t('language.label')}
        <select
          aria-label={t('language.label')}
          className="rounded-md border px-3 py-2"
          value={current.locale}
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

      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          update.mutate({ timezone: timezoneValue });
        }}
      >
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          {t('timezone.label')}
          <input
            aria-label={t('timezone.label')}
            className="rounded-md border px-3 py-2"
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
        <span className="text-xs text-slate-500" data-testid="timezone-value">
          {current.timezone}
        </span>
        <button
          type="submit"
          className="w-fit rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          disabled={update.isPending}
        >
          {t('save')}
        </button>
      </form>

      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        {t('weekStart.label')}
        <select
          aria-label={t('weekStart.label')}
          className="rounded-md border px-3 py-2"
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

      {update.isError ? <p className="text-sm text-red-700">{t('error')}</p> : null}
      <p className="text-xs text-slate-500">{locale}</p>
    </div>
  );
}
