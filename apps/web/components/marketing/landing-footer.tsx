'use client';

import { useLocale, useTranslations } from 'next-intl';
import { BrandLogo } from '@/components/layout/brand-logo';

const legalLink =
  'rounded-control text-xs text-[#6B7280] transition hover:text-ink focus-visible:outline-2 dark:text-[#9DA0A6] dark:hover:text-white';

export function LandingFooter() {
  const t = useTranslations('landingFooter');
  const tShell = useTranslations('shell');
  const locale = useLocale();
  const year = 2026;

  return (
    <footer className="bg-white px-[8%] py-6 dark:bg-[#1E1F24]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-[#E5E7EB] pt-5 dark:border-white/10">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <BrandLogo href="/" name={tShell('brand')} size="lg" />
          <a href={`/${locale}/privacy`} className={legalLink}>
            {t('legal.privacy')}
          </a>
          <a href={`/${locale}/terms`} className={legalLink}>
            {t('legal.terms')}
          </a>
        </div>
        <p className="text-xs text-[#6B7280] dark:text-[#9DA0A6]">
          {t('legal.copyright', { year })}
        </p>
      </div>
    </footer>
  );
}
