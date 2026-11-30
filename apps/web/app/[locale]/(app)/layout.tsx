import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { LocaleHeader } from '@/components/layout/locale-header';
import { routing } from '@/i18n/routing';

// M1 supplies AuthGate when there is a real authenticated route and refresh contract.
export default async function AppShell({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return (
    <>
      <LocaleHeader locale={locale} />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        {children}
      </main>
    </>
  );
}
