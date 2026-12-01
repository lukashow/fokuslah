import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { AppShell } from '@/components/layout/app-shell';
import { routing } from '@/i18n/routing';

// M1 supplies AuthGate when there is a real authenticated route and refresh contract.
export default async function AuthenticatedLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return <AppShell>{children}</AppShell>;
}
