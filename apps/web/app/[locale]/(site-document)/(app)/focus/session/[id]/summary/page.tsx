import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FocusSessionSummaryView } from '@/features/focus-sessions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('focus.summary');
  return { title: t('title') };
}

export default async function FocusSessionSummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
      <FocusSessionSummaryView sessionId={id} />
    </div>
  );
}
