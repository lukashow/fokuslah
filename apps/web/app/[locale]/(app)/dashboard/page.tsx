import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DashboardView } from '@/features/analytics';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('dashboard');
  return { title: t('title') };
}

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
      <DashboardView />
    </div>
  );
}
