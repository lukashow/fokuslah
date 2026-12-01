import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { APP_ROUTES } from '@fokuslah/shared';
import { LogoutButton } from '@/features/auth/logout-button';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.onboardingPlaceholder');
  return { title: t('title') };
}

/**
 * M1-01 placeholder: AC-AUTH-11 redirects a freshly verified user here.
 * M1-03 replaces this with the real onboarding wizard (category, goals…).
 */
export default async function OnboardingPage() {
  const t = await getTranslations('auth.onboardingPlaceholder');
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-dvh max-w-6xl flex-col items-center justify-center gap-6 px-5 py-8 sm:px-8"
    >
      <h1 className="text-xl font-semibold text-slate-900">{t('title')}</h1>
      <p className="max-w-sm text-center text-sm text-slate-600">{t('body')}</p>
      <div className="flex items-center gap-3">
        <Link
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          href={APP_ROUTES.DASHBOARD}
        >
          {t('continue')}
        </Link>
        <LogoutButton />
      </div>
    </main>
  );
}
