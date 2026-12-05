'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Link } from '@/i18n/navigation';
import { AuthForm } from './auth-form';
import { authErrorCode, useResetPasswordMutation } from './hooks';

/**
 * FR-AUTH-09: the reset token (30 min, single use) comes from the mailed
 * link. A successful reset revokes every session and returns to login.
 */
export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const tError = useTranslations('errors');
  const params = useSearchParams();
  const router = useRouter();
  const reset = useResetPasswordMutation();
  const token = params.get('token');

  if (!token) {
    return (
      <div className="flex w-full flex-col gap-6">
        <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
          {t('reset.title')}
        </h1>
        <p role="alert" className="text-sm text-red-600">
          {t('reset.missingToken')}
        </p>
        <Link
          className="text-sm font-medium text-ink underline dark:text-white"
          href={`${APP_ROUTES.FORGOT_PASSWORD}?legacy=1`}
        >
          {t('reset.requestNew')}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">
          {t('reset.eyebrow')}
        </p>
        <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
          {t('reset.title')}
        </h1>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {t('reset.body')}
        </p>
      </header>

      <AuthForm
        labels={{ password: t('reset.newPassword') }}
        confirmPassword={{
          label: t('reset.confirmPassword'),
          policyMessage: t('passwordPolicy'),
          mismatchMessage: t('passwordMismatch'),
        }}
        submit={t('reset.submit')}
        submitting={t('reset.submitting')}
        busy={reset.isPending}
        onSubmit={async (values) => {
          try {
            await reset.mutateAsync({ token, password: values.password ?? '' });
            router.push(`${APP_ROUTES.LOGIN}?reset=success&legacy=1`);
          } catch {
            // 410 AUTH_TOKEN_INVALID renders below.
          }
        }}
      />
      {reset.error ? (
        <p role="alert" className="text-sm text-red-600">
          {tError(authErrorCode(reset.error, 'AUTH_TOKEN_INVALID'))}
        </p>
      ) : null}
    </div>
  );
}
