import { LOCALES, type Locale } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

export async function LocaleHeader({ locale }: { locale: Locale }) {
  const t = await getTranslations('shell');
  return (
    <header className="border-b border-black/5 bg-white/70 backdrop-blur-md dark:border-white/10 dark:bg-[#16161a]/80">
      <a
        className="sr-only rounded-control bg-white p-3 text-ink focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:outline-2"
        href="#main-content"
      >
        {t('skip')}
      </a>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <Link
          href={`/${locale}`}
          className="inline-flex items-center gap-2 rounded-control text-xl font-semibold tracking-tight text-ink dark:text-white focus-visible:outline-2"
        >
          <span className="inline-grid size-9 place-items-center rounded-tile bg-ink text-white dark:bg-white dark:text-ink">
            <Icon name="target-arrow" className="size-5" />
          </span>
          {t('brand')}
        </Link>
        <nav
          aria-label={t('languages')}
          className="flex flex-wrap gap-1 rounded-control border border-black/10 bg-white/75 p-1 text-sm dark:border-white/10 dark:bg-white/5"
        >
          {LOCALES.map((language) => (
            <Link
              key={language}
              href={`/${language}`}
              hrefLang={language}
              lang={language}
              prefetch={false}
              aria-current={language === locale ? 'page' : undefined}
              className="rounded-control px-3 py-2 text-muted-foreground hover:text-ink focus-visible:outline-2 aria-[current=page]:bg-ink aria-[current=page]:font-semibold aria-[current=page]:text-white dark:hover:text-white"
            >
              {t(`names.${language}`)}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
