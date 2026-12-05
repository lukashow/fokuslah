import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AnalyticsView } from '@/features/analytics';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('analytics');
  return { title: t('title') };
}

export default function AnalyticsPage() {
  return <AnalyticsView />;
}
