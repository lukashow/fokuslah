import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { AndroidHandoffPanel } from '@/features/auth/android-handoff-panel';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.androidHandoff');
  return { title: t('title') };
}

export default function AndroidHandoffPage() {
  return (
    <Suspense>
      <AndroidHandoffPanel />
    </Suspense>
  );
}
