import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PrivacySettings } from '@/features/users';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings.privacy');
  return { title: t('title') };
}

export default function PrivacySettingsPage() {
  return <PrivacySettings />;
}
