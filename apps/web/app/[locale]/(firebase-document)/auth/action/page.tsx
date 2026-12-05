import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider, useTranslations } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { emailActionLocale, firebaseBrowserEnabled } from '@/lib/firebase-auth-boundary';
import { getPublicWebEnv } from '@/lib/env';
import { EmailAction } from '@/features/auth/email-action';
import { AuthProgress } from '@/features/auth/auth-progress';

type Props = {
  searchParams: Promise<{
    lang?: string | string[];
    continueUrl?: string | string[];
    mode?: string | string[];
  }>;
};

function EmailActionLoading() {
  const t = useTranslations('auth.firebase');
  return <AuthProgress label={t('checkingAction')} />;
}

async function LocalizedEmailAction({ searchParams }: Props) {
  // Never pass the email action code as a server prop.
  const { lang, continueUrl, mode } = await searchParams;
  const locale = emailActionLocale(lang, continueUrl, getPublicWebEnv().appOrigin);
  const initialReset = mode === 'resetPassword';
  if (!locale) return <EmailAction initialReset={initialReset} />;
  const { auth } = await getMessages({ locale });
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth }}>
      <EmailAction initialReset={initialReset} />
    </NextIntlClientProvider>
  );
}

export default function EmailActionPage(props: Props) {
  if (!firebaseBrowserEnabled()) notFound();
  return (
    <Suspense fallback={<EmailActionLoading />}>
      <LocalizedEmailAction {...props} />
    </Suspense>
  );
}
