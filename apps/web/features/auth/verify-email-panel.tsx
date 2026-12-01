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
      <div className="flex w-full flex-col gap-6">
        <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
          {t('verifyEmail.title')}
        </h1>
        <p role="alert" className="text-sm text-red-600">
          {t('verifyEmail.missingToken')}
        </p>
        <Link
          className="text-sm font-medium text-ink underline dark:text-white"
          href={APP_ROUTES.LOGIN}
        >
          {t('verifyEmail.backToLogin')}
        </Link>
      </div>
    );
  }

  if (verify.isSuccess) {
    return (
      <div className="flex w-full flex-col gap-6">
        <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
          {t('verifyEmail.title')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('verifyEmail.success')}</p>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">
          {t('verifyEmail.eyebrow')}
        </p>
        <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
          {t('verifyEmail.title')}
        </h1>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {t('verifyEmail.body')}
        </p>
      </header>
      <p className="text-sm text-muted-foreground">{t('verifyEmail.working')}</p>
      {verify.error ? (
        <p role="alert" className="text-sm text-red-600">
          {tError(authErrorCode(verify.error, 'AUTH_TOKEN_INVALID'))}
        </p>
      ) : null}
    </div>
  );
}
