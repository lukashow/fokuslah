import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';
import { LocaleHeader } from '@/components/layout/locale-header';
import { LandingFooter } from '@/components/marketing/landing-footer';
import { MarketingMotionRoot } from '@/components/motion/marketing-motion-root';
import { LegalArticle } from '@/components/marketing/legal-article';
import { routing } from '@/i18n/routing';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('legal.privacy');
  return { title: t('title') };
}

export default async function PrivacyPage() {
  const locale = await getLocale();
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations('legal.privacy');
  return (
    <MarketingMotionRoot>
      <div className="min-h-dvh bg-white dark:bg-[#1E1F24]">
        <LocaleHeader locale={locale} />
        <main id="main-content" className="mx-auto max-w-3xl px-5 py-16 sm:px-8">
          <LegalArticle
            eyebrow={t('eyebrow')}
            title={t('title')}
            updated={t('updated')}
            sections={t.raw('sections')}
          />
        </main>
        <LandingFooter />
      </div>
    </MarketingMotionRoot>
  );
}
