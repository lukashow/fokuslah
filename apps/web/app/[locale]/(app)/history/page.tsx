import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FocusHistoryView } from '@/features/focus-sessions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('focus.history');
  return { title: t('title') };
}

export default function HistoryPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
      <FocusHistoryView />
    </div>
  );
}
