import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { FirebaseAuthRoute } from '@/features/auth/firebase-auth-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.verifyEmail');
  return { title: t('title') };
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <FirebaseAuthRoute route="verify" />
    </Suspense>
  );
}
