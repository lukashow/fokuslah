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
      <div className="flex w-full max-w-sm flex-col gap-4">
        <p className="text-sm text-slate-700">{t('forgot.sent')}</p>
        <Link className="text-sm text-slate-900 underline" href={APP_ROUTES.LOGIN}>
          {t('forgot.backToLogin')}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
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
    </div>
  );
}
