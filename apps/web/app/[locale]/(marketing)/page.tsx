import { getLocale } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';
import { LocaleHeader } from '@/components/layout/locale-header';
import { Landing } from '@/components/layout/landing';
import { LandingFooter } from '@/components/marketing/landing-footer';
import { Testimonials } from '@/components/marketing/testimonials';
import { routing } from '@/i18n/routing';

export default async function HomePage() {
  const locale = await getLocale();
  if (!hasLocale(routing.locales, locale)) notFound();
  return (
    <>
      <LocaleHeader locale={locale} />
      <Landing />
      <Testimonials />
      <LandingFooter />
    </>
  );
}
