import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { headers } from 'next/headers';
import type { Theme } from '@fokuslah/shared';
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

export default async function LocaleLayout({
  children,
  params,
  authTheme,
}: Props & { children: ReactNode; authTheme?: Theme }) {
  // Nonced framework scripts must be rendered for this request, not shared as static HTML.
  await connection();
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Explicit preferences come from validated cookie values. Only SYSTEM needs
  // the browser's media query, before the auth document is first painted.
  const nonce = authTheme === 'SYSTEM' ? (await headers()).get('x-nonce') : null;
  return (
    <html
      lang={locale}
      className={authTheme === 'DARK' ? 'dark' : undefined}
      suppressHydrationWarning={authTheme === 'SYSTEM'}
    >
      {nonce && (
        <head>
          <script nonce={nonce}>
            {
              "document.documentElement.classList.toggle('dark',!matchMedia('(prefers-color-scheme: light)').matches)"
            }
          </script>
        </head>
      )}
      <body>
        <NextIntlClientProvider>
          <AppProviders initialTheme={authTheme}>{children}</AppProviders>
          <ServiceWorkerRegistration />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
