import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { AppShell } from '@/components/layout/app-shell';
import { AuthGate } from '@/components/layout/auth-gate';
import { AmbienceProvider } from '@/features/ambience';
import { HabitReminderProvider } from '@/features/habits';
import { routing } from '@/i18n/routing';

// AuthGate currently only waits for the session restore; the §8 redirects come later.
export default async function AuthenticatedLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return (
    <AppShell>
      <AuthGate>
        <AmbienceProvider>
          <HabitReminderProvider>{children}</HabitReminderProvider>
        </AmbienceProvider>
      </AuthGate>
    </AppShell>
  );
}
