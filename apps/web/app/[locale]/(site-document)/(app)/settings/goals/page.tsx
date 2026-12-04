import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { GoalsForm } from '@/features/users';
import { SettingsShell } from '@/components/layout/settings-shell';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings.goals');
  return { title: t('title') };
}

export default function GoalsSettingsPage() {
  return (
    <SettingsShell>
      <GoalsForm />
    </SettingsShell>
  );
}
