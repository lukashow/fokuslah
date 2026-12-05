import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PreferencesForm } from '@/features/users';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings.nav');
  return { title: t('general') };
}

export default function PreferencesPage() {
  return <PreferencesForm />;
}
