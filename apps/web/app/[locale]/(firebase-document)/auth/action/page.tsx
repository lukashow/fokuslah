import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider, useTranslations } from 'next-intl';
import { getMessages } from 'next-intl/server';
import {
  emailActionLocale,
  firebaseBrowserEnabled,
  mailboxLinkingEnabled,
} from '@/lib/firebase-auth-boundary';
import { getPublicWebEnv } from '@/lib/env';
import { EmailAction } from '@/features/auth/email-action';
import { AuthProgress } from '@/features/auth/auth-progress';
import { MailboxLinkAction } from '@/features/auth/mailbox-linking';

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

async function LocalizedEmailAction({ lang, continueUrl, mode }: Awaited<Props['searchParams']>) {
  if (mode === 'mailboxLink' || mode === 'mailboxRequested' || mode === 'mailboxCancelled') {
    if (!mailboxLinkingEnabled()) notFound();
    return <MailboxLinkAction key={mode} mode={mode} />;
  }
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

export default async function EmailActionPage({ searchParams }: Props) {
  // Reject the old sign-in action before rendering the Suspense fallback.
  const { lang, continueUrl, mode } = await searchParams;
  if (!firebaseBrowserEnabled() || mode === 'emailSignIn') notFound();
  return (
    <Suspense fallback={<EmailActionLoading />}>
      <LocalizedEmailAction lang={lang} continueUrl={continueUrl} mode={mode} />
    </Suspense>
  );
}
