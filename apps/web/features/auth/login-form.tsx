'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES, EXTENSION_LOGIN_TOKEN_LENGTH } from '@fokuslah/shared';
import { Link, useRouter } from '@/i18n/navigation';
import { legacyLoginTarget } from '@/lib/firebase-auth-boundary';
import { AuthForm } from './auth-form';
import { AuthErrorAlert } from './auth-error-alert';
import { authErrorCode, useLoginMutation } from './hooks';

/** FR-AUTH-06: identical 401 for wrong email and wrong password. */
export function LoginForm() {
  const t = useTranslations('auth');
  const tError = useTranslations('errors');
  const router = useRouter();
  const params = useSearchParams();
  const login = useLoginMutation();
  const [invalidToken, setInvalidToken] = useState(false);

  // Only same-origin relative `next` targets are honoured (user flows §2).
  const target = legacyLoginTarget(params.get('next')) ?? APP_ROUTES.DASHBOARD;

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-2 text-center">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">
          {t('login.eyebrow')}
        </p>
        <h1 className="text-4xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[42px]">
          {t('login.title')}
        </h1>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {t('login.body')}
        </p>
      </header>

      <AuthForm
        credentialMinLength={EXTENSION_LOGIN_TOKEN_LENGTH}
        labels={{
          email: t('login.email'),
          password: t('firebase.signInToken'),
        }}
        submit={t('login.submit')}
        submitting={t('login.submitting')}
        busy={login.isPending}
        onSubmit={async (values) => {
          setInvalidToken(false);
          const token = values.password?.trim() ?? '';
          if (token.length !== EXTENSION_LOGIN_TOKEN_LENGTH || !/^[A-Za-z0-9_-]+$/.test(token)) {
            setInvalidToken(true);
            return;
          }
          try {
            const result = await login.mutateAsync({
              email: values.email ?? '',
              password: token,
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
            // The banner below maps the error code; non-API failures render GENERIC.
          }
        }}
      />

      {invalidToken || login.error ? (
        <AuthErrorAlert>
          {/* Only an explicit AUTH_INVALID_CREDENTIALS response may blame the credentials. */}
          {invalidToken || authErrorCode(login.error, 'GENERIC') === 'AUTH_INVALID_CREDENTIALS'
            ? t('firebase.credentialErrors.invalidSignInToken')
            : tError(authErrorCode(login.error, 'GENERIC'))}
        </AuthErrorAlert>
      ) : null}
      <p className="flex flex-wrap items-center justify-center gap-2 text-center text-sm text-muted-foreground">
        <span
          aria-hidden="true"
          className="grid size-4 place-items-center rounded-full border border-current text-[10px]"
        >
          i
        </span>
        {t('login.noAccount')}{' '}
        <Link
          className="font-semibold text-ink underline-offset-2 hover:underline dark:text-white"
          href={APP_ROUTES.REGISTER}
        >
          {t('login.registerLink')}
        </Link>
      </p>
    </div>
  );
}
