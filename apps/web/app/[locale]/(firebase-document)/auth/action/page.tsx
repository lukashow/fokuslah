import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { emailActionLocale, firebaseBrowserEnabled } from '@/lib/firebase-auth-boundary';
import { getPublicWebEnv } from '@/lib/env';
import { EmailAction } from '@/features/auth/email-action';

export default async function EmailActionPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string | string[]; continueUrl?: string | string[] }>;
}) {
  if (!firebaseBrowserEnabled()) notFound();
  // Never pass the email action code as a server prop.
  const { lang, continueUrl } = await searchParams;
  const locale = emailActionLocale(lang, continueUrl, getPublicWebEnv().appOrigin);
  if (!locale) return <EmailAction />;
  const { auth } = await getMessages({ locale });
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth }}>
      <EmailAction />
    </NextIntlClientProvider>
  );
}
