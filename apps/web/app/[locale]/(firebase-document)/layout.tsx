import type { ReactNode } from 'react';
import AuthLayout from '@/components/layout/auth-layout';
import LocaleDocument from '@/components/layout/locale-document';

export { generateMetadata } from '@/components/layout/locale-document';

// A separate HTML root forces document navigation in both directions (CR-0025).
export default function FirebaseDocument({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  return (
    <LocaleDocument params={params}>
      <AuthLayout params={params}>{children}</AuthLayout>
    </LocaleDocument>
  );
}
