import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PreferencesForm } from '@/features/users';
import { SettingsShell } from '@/components/layout/settings-shell';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings.preferences');
  return { title: t('title') };
}

export default function PreferencesPage() {
  return (
    <SettingsShell>
      <PreferencesForm />
    </SettingsShell>
  );
}
