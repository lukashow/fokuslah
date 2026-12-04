import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { FirebaseAuthRoute } from '@/features/auth/firebase-auth-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.forgot');
  return { title: t('title') };
}

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <FirebaseAuthRoute route="forgot" />
    </Suspense>
  );
}
