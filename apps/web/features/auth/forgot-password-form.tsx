'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { APP_ROUTES } from '@fokuslah/shared';
import { Link } from '@/i18n/navigation';
import { AuthForm } from './auth-form';
import { authErrorCode, useForgotPasswordMutation } from './hooks';

/**
 * FR-AUTH-09: always the same confirmation regardless of account existence,
 * so the page never reveals whether an email is registered.
 */
export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const tError = useTranslations('errors');
  const forgot = useForgotPasswordMutation();
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div className="flex w-full flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground">
            {t('forgot.eyebrow')}
          </p>
          <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
            {t('forgot.title')}
          </h1>
        </header>
        <p className="text-sm text-muted-foreground">{t('forgot.sent')}</p>
        <Link
          className="text-sm font-medium text-ink underline dark:text-white"
          href={`${APP_ROUTES.LOGIN}?legacy=1`}
        >
          {t('forgot.backToLogin')}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">
          {t('forgot.eyebrow')}
        </p>
        <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
          {t('forgot.title')}
        </h1>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {t('forgot.body')}
        </p>
      </header>

      <AuthForm
        labels={{ email: t('forgot.email') }}
        submit={t('forgot.submit')}
        submitting={t('forgot.submitting')}
        busy={forgot.isPending}
        onSubmit={async (values) => {
          try {
            await forgot.mutateAsync({ email: values.email ?? '' });
            setSent(true);
          } catch {
            setSent(true); // Same outcome: never reveal account existence.
          }
        }}
      />
      {forgot.error ? (
        <p role="alert" className="text-sm text-red-600">
          {tError(authErrorCode(forgot.error, 'RATE_LIMITED'))}
        </p>
      ) : null}
      <Link
        className="text-xs text-muted-foreground underline hover:text-ink"
        href={`${APP_ROUTES.LOGIN}?legacy=1`}
      >
        {t('forgot.backToLogin')}
      </Link>
    </div>
  );
}
