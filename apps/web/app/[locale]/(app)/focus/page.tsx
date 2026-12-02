import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PhoneCompanionPanel } from '@/features/devices';
import { FocusSetupForm } from '@/features/focus-sessions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('focus.setup');
  return { title: t('title') };
}

export default function FocusPage() {
  return (
    <>
      <FocusSetupForm />
      <PhoneCompanionPanel />
    </>
  );
}
