'use client';
import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Link } from '@/i18n/navigation';
import { authErrorCode, useVerifyEmailMutation } from './hooks';

/**
 * FR-AUTH-04: consuming the mailed token activates the account. The token is
 * consumed exactly once on mount; success redirects to onboarding (M1-03 owns
 * the real wizard; a placeholder route exists meanwhile).
 */
export function VerifyEmailPanel() {
  const t = useTranslations('auth');
  const tError = useTranslations('errors');
  const params = useSearchParams();
  const router = useRouter();
  const verify = useVerifyEmailMutation();
  const token = params.get('token');
  const attempted = useRef(false);

  useEffect(() => {
    if (token && !attempted.current) {
      attempted.current = true;
      void verify.mutateAsync({ token }).then(
        () => router.push(APP_ROUTES.ONBOARDING),
        () => {
          // Consumed/expired tokens render the 410 message below.
        },
      );
    }
  }, [token, verify, router]);

  if (!token) {
    return (
      <div className="flex w-full max-w-sm flex-col gap-4">
        <p role="alert" className="text-sm text-red-600">
          {t('verifyEmail.missingToken')}
        </p>
        <Link className="text-sm text-slate-900 underline" href={APP_ROUTES.LOGIN}>
          {t('verifyEmail.backToLogin')}
        </Link>
      </div>
    );
  }

  if (verify.isSuccess) {
    return (
      <div className="flex w-full max-w-sm flex-col gap-4">
        <p className="text-sm text-slate-700">{t('verifyEmail.success')}</p>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
      <p className="text-sm text-slate-700">{t('verifyEmail.working')}</p>
      {verify.error ? (
        <p role="alert" className="text-sm text-red-600">
          {tError(authErrorCode(verify.error, 'AUTH_TOKEN_INVALID'))}
        </p>
      ) : null}
    </div>
  );
}
