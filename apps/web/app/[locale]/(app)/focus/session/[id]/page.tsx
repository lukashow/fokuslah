import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FocusSessionView } from '@/features/focus-sessions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('focus.session');
  return { title: t('title') };
}

export default async function FocusSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
      <FocusSessionView sessionId={id} />
    </div>
  );
}
