import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PreferencesForm } from '@/features/users';
import { CatalogSettingsLinks } from '@/components/catalog/settings-links';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings.preferences');
  return { title: t('title') };
}

export default function PreferencesPage() {
  return (
    <>
      <CatalogSettingsLinks />
      <PreferencesForm />
    </>
  );
}
