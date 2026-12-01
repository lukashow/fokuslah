import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PreferencesForm } from '@/features/users';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings.preferences');
  return { title: t('title') };
}

export default function PreferencesPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
      <PreferencesForm />
    </main>
  );
}
