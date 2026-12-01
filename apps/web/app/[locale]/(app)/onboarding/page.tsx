import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { OnboardingWizard } from '@/features/users';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('onboarding');
  return { title: t('title') };
}

export default function OnboardingPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-5 py-8 sm:px-8"
    >
      <OnboardingWizard />
    </main>
  );
}
