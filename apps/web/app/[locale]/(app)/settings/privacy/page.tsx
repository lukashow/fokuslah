import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PrivacySettings } from '@/features/users';
import { SettingsShell } from '@/components/layout/settings-shell';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings.privacy');
  return { title: t('title') };
}

export default function PrivacySettingsPage() {
  return (
    <SettingsShell>
      <PrivacySettings />
    </SettingsShell>
  );
}
