'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { LOCALES, type Locale } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { useMeQuery, useUpdatePreferencesMutation } from '@/features/users';
import { Link, usePathname } from '@/i18n/navigation';

/**
 * Language dropdown for the public shell. Selecting a language:
 * 1. keeps the visitor on the current page by replacing the locale segment;
 * 2. persists `locale` in the signed-in user's preference document, so the
 *    choice follows them across tabs, reloads and later sessions.
 */
const shortLabels: Record<Locale, string> = { en: 'EN', ms: 'BM', 'zh-CN': '中文' };

export function LocaleMenu({
  compact = false,
  queryForLocale,
}: { compact?: boolean; queryForLocale?: (locale: Locale) => string } = {}) {
  const t = useTranslations('shell');
  const current = useLocale() as Locale;
  const pathname = usePathname();
  const me = useMeQuery();
  const update = useUpdatePreferencesMutation();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const persist = (locale: Locale) => {
    setOpen(false);
    // Anonymous visitors have no preference document; the locale route is enough.
    if (me.data) update.mutate({ locale });
  };

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`${t('languages')}: ${t(`names.${current}`)}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-control border border-black/10 bg-white/75 px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-white focus-visible:outline-2 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
      >
        {compact ? shortLabels[current] : <Icon name="world" className="size-4" />}
        <Icon
          name="chevron-down"
          className={cn('size-4 transition-transform', open && 'rotate-180')}
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={t('languages')}
          className="absolute right-0 z-100 mt-2 min-w-44 overflow-hidden rounded-tile border border-black/10 bg-white p-1.5 shadow-[0_12px_32px_rgb(0_0_0/0.18)] dark:border-white/10 dark:bg-[#1d1e24]"
        >
          {LOCALES.map((language) => {
            const active = language === current;
            const query = queryForLocale?.(language);
            return (
              <Link
                key={language}
                href={query ? pathname + '?' + query : pathname}
                prefetch={compact ? false : undefined}
                locale={language}
                hrefLang={language}
                lang={language}
                role="menuitemradio"
                aria-checked={active}
                onClick={() => persist(language)}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                  active
                    ? 'bg-ink font-semibold text-white'
                    : 'text-muted-foreground hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-white',
                )}
              >
                {compact ? shortLabels[language] : t(`names.${language}`)}
                {active ? <Icon name="check" className="size-4" /> : null}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
