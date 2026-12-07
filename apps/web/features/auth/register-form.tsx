'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES, TERMS_VERSION } from '@fokuslah/shared';
import { Checkbox } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import { AuthForm } from './auth-form';
import { AuthErrorAlert } from './auth-error-alert';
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
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-2 text-center">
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
          if (!acceptedTerms) return;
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
        <label className="flex flex-wrap items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <Checkbox
            checked={acceptedTerms}
            onCheckedChange={(value) => setAcceptedTerms(value === true)}
          />
          {t('register.acceptTerms')}
        </label>
      </AuthForm>

      {register.error ? (
        <AuthErrorAlert>
          {tError(authErrorCode(register.error, 'VALIDATION_FAILED'))}
        </AuthErrorAlert>
      ) : null}
      <p className="flex flex-wrap items-center justify-center gap-2 text-center text-sm text-muted-foreground">
        <span
          aria-hidden="true"
          className="grid size-4 place-items-center rounded-full border border-current text-[10px]"
        >
          i
        </span>
        {t('register.hasAccount')}{' '}
        <Link
          className="font-semibold text-ink underline-offset-2 hover:underline dark:text-white"
          href={APP_ROUTES.LOGIN}
        >
          {t('register.loginLink')}
        </Link>
      </p>
    </div>
  );
}
