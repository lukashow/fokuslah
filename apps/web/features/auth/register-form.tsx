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
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">
          {t('register.eyebrow')}
        </p>
        <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
          {t('register.title')}
        </h1>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {t('register.body')}
        </p>
      </header>

      <AuthForm
        labels={{
          email: t('register.email'),
          displayName: t('register.displayName'),
          password: t('register.password'),
        }}
        confirmPassword={{
          label: t('register.confirmPassword'),
          policyMessage: t('passwordPolicy'),
          mismatchMessage: t('passwordMismatch'),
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
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" name="acceptTerms" required className="accent-ink" />
          {t('register.acceptTerms')}
        </label>
      </AuthForm>

      {register.error ? (
        <p role="alert" className="text-sm text-red-600">
          {tError(authErrorCode(register.error, 'VALIDATION_FAILED'))}
        </p>
      ) : null}
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span
          aria-hidden="true"
          className="grid size-4 place-items-center rounded-full border border-current text-[10px]"
        >
          i
        </span>
        {t('register.hasAccount')}{' '}
        <Link className="font-medium text-ink underline dark:text-white" href={APP_ROUTES.LOGIN}>
          {t('register.loginLink')}
        </Link>
      </p>
    </div>
  );
}
