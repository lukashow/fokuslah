import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AmbienceSettings } from '@/features/ambience/components/ambience-settings';
import { CatalogSettingsLinks } from '@/components/catalog/settings-links';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('ambience');
  return { title: t('title') };
}

export default function AmbienceSettingsPage() {
  return (
    <>
      <CatalogSettingsLinks />
      <AmbienceSettings />
    </>
  );
}
