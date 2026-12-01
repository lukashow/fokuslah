'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { APP_ROUTES } from '@fokuslah/shared';
import { Link } from '@/i18n/navigation';
import { authErrorCode, useResendVerificationMutation } from './hooks';

/** FR-AUTH-05: resend is limited to 1 per 60 s and 5 per day per user. */
const COOLDOWN_SECONDS = 60;

/**
 * "Check your inbox" page state: instructions plus the resend button with a
 * visible cooldown. RATE_LIMITED renders the server's reason.
 */
export function VerifyEmailPendingPanel() {
  const t = useTranslations('auth');
  const tError = useTranslations('errors');
  const resend = useResendVerificationMutation();
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((remaining) => remaining - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
      <h1 className="text-xl font-semibold text-slate-900">{t('pending.title')}</h1>
      <p className="text-sm text-slate-700">{t('pending.instructions')}</p>
      <button
        type="button"
        disabled={resend.isPending || cooldown > 0}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        onClick={() => {
          resend.mutate(undefined, {
            onSuccess: () => setCooldown(COOLDOWN_SECONDS),
            onError: () => setCooldown(COOLDOWN_SECONDS),
          });
        }}
      >
        {cooldown > 0
          ? t('pending.cooldown', { seconds: cooldown })
          : resend.isPending
            ? t('pending.resending')
            : t('pending.resend')}
      </button>
      {resend.error ? (
        <p role="alert" className="text-sm text-red-600">
          {tError(authErrorCode(resend.error, 'RATE_LIMITED'))}
        </p>
      ) : null}
      <Link className="text-sm text-slate-900 underline" href={APP_ROUTES.LOGIN}>
        {t('pending.backToLogin')}
      </Link>
    </div>
  );
}
