import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import AuthLayout from '@/components/layout/auth-layout';
import LocaleDocument from '@/components/layout/locale-document';
import { AUTH_THEME_COOKIE, readAuthAppearance } from '@/features/auth/auth-appearance';
import { firebaseBrowserEnabled } from '@/lib/firebase-auth-boundary';

export { generateMetadata } from '@/components/layout/locale-document';

// A separate HTML root forces document navigation in both directions (CR-0025).
export default async function FirebaseDocument({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const enabled = firebaseBrowserEnabled();
  const theme = enabled
    ? readAuthAppearance((await cookies()).get(AUTH_THEME_COOKIE)?.value)
    : undefined;
  return (
    <LocaleDocument params={params} authTheme={theme}>
      <AuthLayout params={params} persistAppearance={enabled}>
        {children}
      </AuthLayout>
    </LocaleDocument>
  );
}
