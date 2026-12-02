import { getLocale } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';
import { LocaleHeader } from '@/components/layout/locale-header';
import { Landing } from '@/components/layout/landing';
import { MarketingMotionRoot } from '@/components/motion/marketing-motion-root';
import { CtaBanner } from '@/components/marketing/cta-banner';
import { LandingFooter } from '@/components/marketing/landing-footer';
import { Testimonials } from '@/components/marketing/testimonials';
import { routing } from '@/i18n/routing';

export default async function HomePage() {
  const locale = await getLocale();
  if (!hasLocale(routing.locales, locale)) notFound();
  return (
    <MarketingMotionRoot>
      <LocaleHeader locale={locale} />
      {/* One atmosphere surface behind every landing band: aura-light in
          light mode, bg-aura-dark in dark mode (globals.css override). */}
      <div className="bg-aura-light relative">
        <Landing />
        <Testimonials />
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <CtaBanner />
        </div>
        <LandingFooter />
      </div>
    </MarketingMotionRoot>
  );
}
