'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { APP_ROUTES } from '@fokuslah/shared';
import { Link } from '@/i18n/navigation';
import { PillButton } from '@/components/design';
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
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">
          {t('pending.eyebrow')}
        </p>
        <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
          {t('pending.title')}
        </h1>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {t('pending.instructions')}
        </p>
      </header>
      <PillButton
        type="button"
        size="lg"
        disabled={resend.isPending || cooldown > 0}
        className="w-fit"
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
      </PillButton>
      {resend.error ? (
        <p role="alert" className="text-sm text-red-600">
          {tError(authErrorCode(resend.error, 'RATE_LIMITED'))}
        </p>
      ) : null}
      <Link
        className="text-xs text-muted-foreground underline hover:text-ink"
        href={APP_ROUTES.LOGIN}
      >
        {t('pending.backToLogin')}
      </Link>
    </div>
  );
}
