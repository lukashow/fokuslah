import { LOCALES, type Locale } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

export async function LocaleHeader({ locale }: { locale: Locale }) {
  const t = await getTranslations('shell');
  return (
    <header className="border-b bg-background">
      <a
        className="sr-only rounded-md bg-background p-3 text-foreground focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:outline-2"
        href="#main-content"
      >
        {t('skip')}
      </a>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <Link
          href={`/${locale}`}
          className="inline-flex items-center gap-2 rounded-md text-xl font-bold tracking-tight focus-visible:outline-2"
        >
          <span className="inline-grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Icon name="target-arrow" className="size-5" />
          </span>
          {t('brand')}
        </Link>
        <nav
          aria-label={t('languages')}
          className="flex flex-wrap gap-1 rounded-xl border p-1 text-sm"
        >
          {LOCALES.map((language) => (
            <Link
              key={language}
              href={`/${language}`}
              hrefLang={language}
              lang={language}
              prefetch={false}
              aria-current={language === locale ? 'page' : undefined}
              className="rounded-lg px-3 py-2 text-muted-foreground hover:text-foreground focus-visible:outline-2 aria-[current=page]:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
            >
              {t(`names.${language}`)}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
