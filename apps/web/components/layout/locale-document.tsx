import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { ServiceWorkerRegistration } from '@/components/pwa/service-worker-registration';
import { routing } from '@/i18n/routing';
import { AppProviders } from '@/providers/app-providers';
import '@/styles/globals.css';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import '@/styles/react-big-calendar.css';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: 'landing' });
  return {
    title: t('title'),
    description: t('description'),
    icons: { icon: '/icons/fokuslah.svg', apple: '/icons/app-192.png' },
  };
}

export default async function LocaleLayout({ children, params }: Props & { children: ReactNode }) {
  // Nonced framework scripts must be rendered for this request, not shared as static HTML.
  await connection();
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>
          <AppProviders>{children}</AppProviders>
          <ServiceWorkerRegistration />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
