import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { FirebaseAuthRoute } from '@/features/auth/firebase-auth-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.login');
  return { title: t('title') };
}

export default function LoginPage() {
  return (
    <Suspense>
      <FirebaseAuthRoute route="login" />
    </Suspense>
  );
}
