import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { HabitsView } from '@/features/habits';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('habits');
  return { title: t('title') };
}

export default function HabitsPage() {
  return <HabitsView />;
}
