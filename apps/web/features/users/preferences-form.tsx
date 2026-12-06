'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { Theme } from '@fokuslah/shared';
import { firebaseAccountLinkingEnabled } from '@/lib/firebase-auth-boundary';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { getThemeStore } from '@/stores/theme';
import { Surface, PageSkeleton } from '@/components/design';
import { SettingsSection } from '@/components/layout/settings-section';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@fokuslah/ui';
import { PushSettings } from '@/features/notifications';
import { usePreferencesQuery, useUpdatePreferencesMutation } from './hooks';
import { ResetOnboarding } from './reset-onboarding';

const THEMES: Theme[] = ['LIGHT', 'DARK', 'SYSTEM'];
const LOCALES = ['en', 'ms', 'zh-CN'] as const;
const WEEKDAYS = ['MONDAY', 'SUNDAY'] as const;

/** FR-USR-04: the platform IANA zone list, sorted by UTC offset then name. */
function utcOffsetMinutes(zone: string, at: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    timeZoneName: 'longOffset',
  }).formatToParts(at);
  const name = parts.find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';
  const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(name);
  if (!match) return 0;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  const hours = String(Math.floor(abs / 60)).padStart(2, '0');
  const mins = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hours}:${mins}`;
}

interface TimezoneGroup {
  offset: number;
  zones: Array<{ zone: string; label: string }>;
}

/**
 * Zones grouped by current UTC offset, sorted by offset then name. Built once
 * per session on first open (lazily) so pages that never open the dropdown
 * pay nothing for the ~400 Intl.DateTimeFormat offset computations.
 */
const timezoneGroups = (() => {
  let cached: TimezoneGroup[] | null = null;
  return () => {
    if (!cached) {
      const now = new Date();
      cached = Intl.supportedValuesOf('timeZone')
        .map((zone) => ({ zone, offset: utcOffsetMinutes(zone, now) }))
        .sort((a, b) => a.offset - b.offset || a.zone.localeCompare(b.zone))
        .reduce<TimezoneGroup[]>((groups, entry) => {
          const last = groups[groups.length - 1];
          const item = { zone: entry.zone, label: entry.zone.replaceAll('_', ' ') };
          if (last && last.offset === entry.offset) last.zones.push(item);
          else groups.push({ offset: entry.offset, zones: [item] });
          return groups;
        }, []);
    }
    return cached;
  };
})();

export function PreferencesForm() {
  const t = useTranslations('settings.preferences');
  const tLink = useTranslations('auth.linking');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const preferences = usePreferencesQuery();
  const update = useUpdatePreferencesMutation();
  const themeStore = getThemeStore();

  // The preference document owns the theme; the provider (and every tab) follows it.
  useEffect(() => {
    if (preferences.data) themeStore.getState().setTheme(preferences.data.theme);
  }, [preferences.data, themeStore]);

  if (preferences.isLoading) return <PageSkeleton label={t('loading')} />;
  if (preferences.isError || !preferences.data) {
    return <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>;
  }
  const current = preferences.data;

  const applyTheme = (theme: Theme) => {
    const previous = current.theme;
    themeStore.getState().setTheme(theme);
    update.mutate({ theme }, { onError: () => themeStore.getState().setTheme(previous) });
  };

  return (
    <SettingsSection title={t('title')} description={t('body')}>
      {firebaseAccountLinkingEnabled() ? (
        <Surface className="mb-5 flex flex-col gap-2">
          <Link className="w-fit font-medium underline" href="/login?link=1">
            {tLink('title')}
          </Link>
          <p className="text-sm text-muted-foreground">{tLink('description')}</p>
        </Surface>
      ) : null}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Surface className="flex flex-col gap-4">
          <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
            {t('appearance')}
          </h2>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            {t('theme.label')}
            <Select
              value={current.theme}
              onValueChange={(value) => applyTheme(value as Theme)}
              disabled={update.isPending}
            >
              <SelectTrigger aria-label={t('theme.label')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {THEMES.map((theme) => (
                  <SelectItem key={theme} value={theme}>
                    {t(`theme.${theme}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            {t('language.label')}
            <Select
              value={locale}
              onValueChange={(next) => {
                update.mutate(
                  { locale: next as (typeof LOCALES)[number] },
                  { onSuccess: () => router.replace(pathname, { locale: next }) },
                );
              }}
              disabled={update.isPending}
            >
              <SelectTrigger aria-label={t('language.label')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOCALES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`language.${value === 'zh-CN' ? 'zhCN' : value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </Surface>

        <Surface className="flex flex-col gap-4">
          <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
            {t('calendar')}
          </h2>

          <TimezoneSelect
            value={current.timezone}
            onValueChange={(value) => update.mutate({ timezone: value })}
            disabled={update.isPending}
            ariaLabel={t('timezone.label')}
          />

          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            {t('weekStart.label')}
            <Select
              value={current.weekStartsOn}
              onValueChange={(value) =>
                update.mutate({ weekStartsOn: value as (typeof WEEKDAYS)[number] })
              }
              disabled={update.isPending}
            >
              <SelectTrigger aria-label={t('weekStart.label')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEEKDAYS.map((day) => (
                  <SelectItem key={day} value={day}>
                    {t(`weekStart.${day}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </Surface>
      </div>

      <PushSettings />

      <ResetOnboarding />

      {update.isError ? (
        <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>
      ) : null}
      <p className="sr-only">{locale}</p>
    </SettingsSection>
  );
}

/**
 * Timezone picker: the full IANA list is long, so the dropdown opens with a
 * search field and renders only zones matching the query (region/city match
 * on the raw zone name, case-insensitive). The zone list with offsets is
 * computed lazily on first open and cached for the session.
 */
function TimezoneSelect({
  value,
  onValueChange,
  disabled,
  ariaLabel,
}: {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  const t = useTranslations('settings.preferences.timezone');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const groups = open ? timezoneGroups() : [];
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? groups
        .map((group) => ({
          ...group,
          zones: group.zones.filter((zone) => zone.zone.toLowerCase().includes(needle)),
        }))
        .filter((group) => group.zones.length > 0)
    : groups;

  return (
    <div className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
      {t('label')}
      <Select
        aria-label={ariaLabel}
        value={value}
        onValueChange={(value) => {
          onValueChange(value);
          setOpen(false);
          setQuery('');
        }}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery('');
        }}
        disabled={disabled}
      >
        <SelectTrigger>
          {/* The item list only renders while open (lazy), so show the
              selected zone directly instead of relying on SelectValue. */}
          <span className="truncate">{value.replaceAll('_', ' ')}</span>
        </SelectTrigger>
        <SelectContent className="max-h-72">
          <div className="sticky top-0 z-10 bg-white/95 p-1.5 backdrop-blur-md dark:bg-[#1d1e24]/95">
            <input
              type="search"
              autoFocus
              aria-label={t('search')}
              placeholder={t('search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                // Let Radix keep keyboard control of the item list.
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
              className="w-full rounded-control border border-black/10 bg-white/80 px-3 py-1.5 text-sm text-ink outline-none placeholder:text-muted-foreground focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white"
            />
          </div>
          <SelectGroup>
            {filtered.length === 0 ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">{t('noResults')}</p>
            ) : (
              filtered.flatMap((group) => [
                <SelectLabel key={`label-${group.offset}`}>
                  {formatOffset(group.offset)}
                </SelectLabel>,
                ...group.zones.map((zone) => (
                  <SelectItem key={zone.zone} value={zone.zone}>
                    {zone.label}
                  </SelectItem>
                )),
              ])
            )}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
