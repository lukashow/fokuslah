import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AmbienceSettings } from '@/features/ambience/components/ambience-settings';
import { SettingsShell } from '@/components/layout/settings-shell';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('ambience');
  return { title: t('title') };
}

export default function AmbienceSettingsPage() {
  return (
    <SettingsShell>
      <AmbienceSettings />
    </SettingsShell>
  );
}
