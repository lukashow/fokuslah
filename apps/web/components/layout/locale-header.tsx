import type { Locale } from '@fokuslah/shared';
import { getTranslations } from 'next-intl/server';
import { HeaderMotion } from '@/components/motion/header-motion';
import { BrandLogo } from './brand-logo';
import { LocaleMenu } from './locale-menu';
import { ThemeToggle } from './theme-toggle';

export async function LocaleHeader({ locale }: { locale: Locale }) {
  const t = await getTranslations('shell');
  return (
    <HeaderMotion>
      <header className="relative z-50 border-b border-black/5 bg-white/70 backdrop-blur-md dark:border-white/10 dark:bg-[#16161a]/80">
        <a
          className="sr-only rounded-control bg-white p-3 text-ink focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:outline-2"
          href="#main-content"
        >
          {t('skip')}
        </a>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <BrandLogo href={`/${locale}`} name={t('brand')} />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LocaleMenu />
          </div>
        </div>
      </header>
    </HeaderMotion>
  );
}
