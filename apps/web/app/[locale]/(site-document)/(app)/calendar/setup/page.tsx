import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CalendarSetup } from '@/features/calendar';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('calendarSetup');
  return { title: t('title') };
}

export default function CalendarSetupPage() {
  return <CalendarSetup />;
}
