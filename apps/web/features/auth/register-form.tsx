'use client';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES, TERMS_VERSION } from '@fokuslah/shared';
import { Link } from '@/i18n/navigation';
import { AuthForm } from './auth-form';
import { authErrorCode, useRegisterMutation } from './hooks';

/**
 * FR-AUTH-01: register creates the account (PENDING_VERIFICATION) and the
 * server sends the verification mail; the web client is signed in and goes
 * to the pending-verification page.
 */
export function RegisterForm() {
  const t = useTranslations('auth');
  const tError = useTranslations('errors');
  const router = useRouter();
  const register = useRegisterMutation();

  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
      <AuthForm
        labels={{
          email: t('register.email'),
          displayName: t('register.displayName'),
          password: t('register.password'),
        }}
        submit={t('register.submit')}
        submitting={t('register.submitting')}
        busy={register.isPending}
        onSubmit={async (values) => {
          try {
            await register.mutateAsync({
              email: values.email ?? '',
              displayName: values.displayName ?? '',
              password: values.password ?? '',
              acceptTerms: true,
              termsVersion: TERMS_VERSION,
            });
            router.push(APP_ROUTES.VERIFY_EMAIL_PENDING);
          } catch {
            // The error banner below renders the server's error code.
          }
        }}
      >
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="acceptTerms" required />
          {t('register.acceptTerms')}
        </label>
      </AuthForm>
      {register.error ? (
        <p role="alert" className="text-sm text-red-600">
          {tError(authErrorCode(register.error, 'VALIDATION_FAILED'))}
        </p>
      ) : null}
      <p className="text-sm text-slate-600">
        {t('register.hasAccount')}{' '}
        <Link className="text-slate-900 underline" href={APP_ROUTES.LOGIN}>
          {t('register.loginLink')}
        </Link>
      </p>
    </div>
  );
}
