import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { VerifyEmailPendingPanel } from '@/features/auth';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.pending');
  return { title: t('title') };
}

export default function VerifyEmailPendingPage() {
  return <VerifyEmailPendingPanel />;
}
