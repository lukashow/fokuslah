'use client';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Link, useRouter } from '@/i18n/navigation';
import { AuthForm } from './auth-form';
import { authErrorCode, useLoginMutation } from './hooks';

/** FR-AUTH-06: identical 401 for wrong email and wrong password. */
export function LoginForm() {
  const t = useTranslations('auth');
  const tError = useTranslations('errors');
  const router = useRouter();
  const params = useSearchParams();
  const login = useLoginMutation();

  // Only same-origin relative `next` targets are honoured (user flows §2).
  const next = params.get('next');
  const target =
    next && next.startsWith('/') && !next.startsWith('//') ? next : APP_ROUTES.DASHBOARD;

  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
      <AuthForm
        labels={{ email: t('login.email'), password: t('login.password') }}
        submit={t('login.submit')}
        submitting={t('login.submitting')}
        busy={login.isPending}
        onSubmit={async (values) => {
          try {
            const result = await login.mutateAsync({
              email: values.email ?? '',
              password: values.password ?? '',
            });
            if (result.user.status === 'PENDING_VERIFICATION') {
              router.push(APP_ROUTES.VERIFY_EMAIL_PENDING);
              return;
            }
            // users.md: ACTIVE users who have not finished setup resume onboarding.
            if (!result.user.onboarding.completed && target === APP_ROUTES.DASHBOARD) {
              router.push(APP_ROUTES.ONBOARDING);
              return;
            }
            router.push(target);
          } catch {
            // The banner below renders AUTH_INVALID_CREDENTIALS.
          }
        }}
      />
      {login.error ? (
        <p role="alert" className="text-sm text-red-600">
          {tError(authErrorCode(login.error, 'AUTH_INVALID_CREDENTIALS'))}
        </p>
      ) : null}
      <p className="text-sm text-slate-600">
        <Link className="text-slate-900 underline" href={APP_ROUTES.FORGOT_PASSWORD}>
          {t('login.forgotPassword')}
        </Link>
      </p>
      <p className="text-sm text-slate-600">
        {t('login.noAccount')}{' '}
        <Link className="text-slate-900 underline" href={APP_ROUTES.REGISTER}>
          {t('login.registerLink')}
        </Link>
      </p>
    </div>
  );
}
