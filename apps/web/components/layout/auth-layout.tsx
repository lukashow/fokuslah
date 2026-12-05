import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { CanyonIllustration } from '@/features/auth/canyon-illustration';
import { CanyonTimeProvider } from '@/features/auth/canyon-time';
import { AuthTopBar } from '@/features/auth/auth-top-bar';

/**
 * Split auth shell from the supplied design: the form column on the left and the
 * retro illustration on the right. Each route still owns its own form + logic.
 */
export default async function AuthLayout({
  children,
  params,
  persistAppearance,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
  persistAppearance?: boolean;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations('auth');

  return (
    <CanyonTimeProvider>
      <div className="grid min-h-dvh grid-cols-1 bg-mist text-ink transition-colors dark:bg-[#121316] dark:text-white lg:grid-cols-2">
        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-col justify-between px-6 py-7 focus:outline-none sm:px-14 lg:px-20"
        >
          <AuthTopBar persistAppearance={persistAppearance} />
          <div className="mx-auto my-auto w-full max-w-[420px] py-12">{children}</div>
          <p className="text-[11px] text-muted-foreground">{t('footer')}</p>
        </main>
        <CanyonIllustration />
      </div>
    </CanyonTimeProvider>
  );
}
