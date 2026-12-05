'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { APP_ROUTES, TERMS_VERSION, hasUsableGitHubEmail } from '@fokuslah/shared';
import { type Locale } from '@fokuslah/shared';
import { FirebaseExchangeSchema, RegisterSchema } from '@fokuslah/schemas';
import { PillButton } from '@/components/design';
import { api } from '@/lib/api-client';
import { firebaseBrowserEnabled, firebaseLoginTarget } from '@/lib/firebase-auth-boundary';
import { useAuthStore } from '@/providers/auth-provider';
import { Link, useRouter } from '@/i18n/navigation';
import { ForgotPasswordForm } from './forgot-password-form';
import { LoginForm } from './login-form';
import { RegisterForm } from './register-form';
import { VerifyEmailPanel } from './verify-email-panel';
import type { FirebaseUser } from './firebase-client';
import { FirebasePasswordField } from './firebase-password-field';
import { authErrorCode } from './hooks';

type Route = 'login' | 'register' | 'forgot' | 'verify';
type SignInContext = {
  githubAccessToken?: string;
  githubReturn?: boolean;
  resumeEmailSignup?: boolean;
  /** The credential came from the email/password form, not a provider redirect. */
  emailPassword?: boolean;
};
const loadFirebase = () => import('./firebase-client');
const inputStyle = 'rounded-control border bg-background px-3 py-2';
const PROVIDER_ACCOUNT_CONFLICT = 'auth/account-exists-with-different-credential';

function passwordPolicyRejected(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error.code === 'auth/password-does-not-meet-requirements' ||
      error.code === 'auth/weak-password')
  );
}

function credentialErrorCode(error: unknown): string {
  if (error instanceof Error && 'code' in error && error.code === PROVIDER_ACCOUNT_CONFLICT) {
    return PROVIDER_ACCOUNT_CONFLICT;
  }
  return authErrorCode(error, 'GENERIC');
}

export function FirebaseAuthRoute({ route }: { route: Route }) {
  const params = useSearchParams();
  const mode = params.get('mode');
  const reauth = route === 'login' && params.get('reauth') === 'delete';
  const firebase = firebaseBrowserEnabled();
  if (
    (!firebase && !reauth) ||
    (!reauth && params.get('legacy') === '1' && (route === 'login' || route === 'forgot'))
  ) {
    if (route === 'register') return <RegisterForm />;
    if (route === 'forgot') return <ForgotPasswordForm />;
    if (route === 'verify') return <VerifyEmailPanel />;
    return <LoginForm />;
  }
  if (route === 'verify') {
    if (mode !== 'verifyEmail' && mode !== 'resetPassword') return <VerifyEmailPanel />;
    return <FirebaseEmailAction mode={mode} code={params.get('oobCode')} />;
  }
  return (
    <FirebaseCredentials
      route={route}
      reauth={reauth}
      finishing={params.get('finish') === '1'}
      next={params.get('next')}
    />
  );
}

function FirebaseCredentials({
  route,
  reauth,
  finishing,
  next,
}: {
  route: Exclude<Route, 'verify'>;
  reauth: boolean;
  finishing: boolean;
  next: string | null;
}) {
  const t = useTranslations('auth.firebase');
  const tError = useTranslations('errors');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const setSession = useAuthStore((state) => state.setSession);
  const appSession = useAuthStore((state) => state.session);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser>();
  const [proof, setProof] = useState('');
  const [notice, setNotice] = useState<'verificationSent' | 'resetSent' | 'githubEmailRequired'>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const handledReturn = useRef(false);
  const signupGitHubProof = useRef<{ token: string; expiresAt: number }>(undefined);
  const signupProofTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const signup = route === 'register';
  const forgot = route === 'forgot';

  const clearSignupProof = useCallback(() => {
    signupGitHubProof.current = undefined;
    if (signupProofTimer.current !== undefined) clearTimeout(signupProofTimer.current);
    signupProofTimer.current = undefined;
  }, []);
  useEffect(() => clearSignupProof, [clearSignupProof]);

  const sendVerification = useCallback(
    async (user: FirebaseUser) => {
      clearSignupProof();
      const { sdk, openFirebase } = await loadFirebase();
      try {
        await sdk.sendEmailVerification(user);
        setNotice('verificationSent');
      } finally {
        setFirebaseUser(undefined);
        await sdk.signOut(await openFirebase());
      }
    },
    [clearSignupProof],
  );

  const prepareSignup = useCallback(
    (user: FirebaseUser, githubAccessToken?: string) => {
      clearSignupProof();
      if (githubAccessToken) {
        const lifetimeMs = 5 * 60_000;
        signupGitHubProof.current = {
          token: githubAccessToken,
          expiresAt: Date.now() + lifetimeMs,
        };
        signupProofTimer.current = setTimeout(clearSignupProof, lifetimeMs);
      }
      setDisplayName(user.displayName?.slice(0, 50) ?? '');
      setFirebaseUser(user);
    },
    [clearSignupProof],
  );

  const finish = useCallback(
    async (
      user: FirebaseUser,
      { githubAccessToken, githubReturn, resumeEmailSignup, emailPassword }: SignInContext = {},
    ) => {
      if (githubReturn && !hasUsableGitHubEmail(user.email)) {
        const { sdk, openFirebase } = await loadFirebase();
        clearSignupProof();
        setNotice('githubEmailRequired');
        await sdk.signOut(await openFirebase());
        return;
      }
      if (!user.emailVerified && !githubAccessToken && !reauth) {
        await sendVerification(user);
        return;
      }
      if (signup && !resumeEmailSignup) {
        prepareSignup(user, githubAccessToken);
        return;
      }
      const { sdk, openFirebase } = await loadFirebase();
      const idToken = await user.getIdToken(true);
      if (reauth) {
        if (!appSession) throw new Error('First-party session required');
        const { data, error } = await api.POST('/auth/firebase/deletion-proof', {
          body: { idToken, githubAccessToken },
        });
        await sdk.signOut(await openFirebase());
        if (!data) throw error;
        setProof(data.proof);
        return;
      }
      const { data, error } = await api.POST('/auth/firebase', {
        body: { idToken, intent: 'LOGIN', githubAccessToken },
      });
      if (!data) {
        const code = authErrorCode(error, 'GENERIC');
        if (githubAccessToken && code === 'AUTH_EMAIL_NOT_VERIFIED') {
          await sendVerification(user);
          return;
        }
        // Only signup submission creates an account: keep the verified credential and
        // show the display-name + Terms form. The recovery also covers a verified
        // email/password sign-in on login whose account was never completed.
        // The form still requires an explicit submission with the current Terms.
        if (
          code === 'AUTH_FIREBASE_SIGNUP_REQUIRED' &&
          (resumeEmailSignup ||
            emailPassword ||
            (githubReturn && process.env.NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF === 'true'))
        ) {
          prepareSignup(user, githubAccessToken);
          return;
        }
      }
      await sdk.signOut(await openFirebase());
      if (!data) throw error;
      setSession({
        accessToken: data.accessToken,
        accessTokenExpiresAt: data.accessTokenExpiresAt,
        userId: data.user.id,
      });
      router.replace(
        data.user.status === 'PENDING_DELETION'
          ? APP_ROUTES.SETTINGS_PRIVACY
          : data.user.onboarding.completed
            ? (firebaseLoginTarget(next, locale) ?? APP_ROUTES.DASHBOARD)
            : APP_ROUTES.ONBOARDING,
      );
    },
    [
      signup,
      reauth,
      appSession,
      router,
      setSession,
      next,
      locale,
      sendVerification,
      prepareSignup,
      clearSignupProof,
    ],
  );

  useEffect(() => {
    if (!firebaseBrowserEnabled() || forgot || (reauth && !appSession)) return;
    let mounted = true;
    void loadFirebase()
      .then(async (firebase) => {
        const result = await firebase.returnedUser();
        if (mounted && result && !handledReturn.current) {
          handledReturn.current = true;
          firebase.clearReturnedUser();
          await finish(result.user, {
            githubAccessToken: firebase.githubEmailToken(result),
            githubReturn: result.providerId === 'github.com',
          });
        }
      })
      .catch((reason: unknown) => {
        if (mounted) setError(credentialErrorCode(reason));
      });
    return () => {
      mounted = false;
    };
  }, [appSession, finish, forgot, reauth]);

  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (reason) {
      setError(
        signup && !finishing && passwordPolicyRejected(reason)
          ? 'policyRejected'
          : credentialErrorCode(reason),
      );
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      const { sdk, openFirebase } = await loadFirebase();
      const auth = await openFirebase();
      auth.languageCode = locale;
      if (forgot) {
        try {
          await sdk.sendPasswordResetEmail(auth, email.trim());
        } catch (reason) {
          if (
            !(reason instanceof Error) ||
            !('code' in reason) ||
            reason.code !== 'auth/user-not-found'
          )
            throw reason;
        }
        setNotice('resetSent');
        return;
      }
      if (signup && !finishing && !RegisterSchema.shape.password.safeParse(password).success) {
        setError('policyRejected');
        return;
      }
      const address = email.trim();
      let result: Awaited<ReturnType<typeof sdk.signInWithEmailAndPassword>>;
      let resumeEmailSignup = signup && finishing;
      if (signup && !finishing) {
        try {
          result = await sdk.createUserWithEmailAndPassword(auth, address, password);
        } catch (reason) {
          // The same form can finish a previous email signup after verification.
          // The provider must authenticate the original email/password pair first.
          if (!(
            reason instanceof Error &&
            'code' in reason &&
            reason.code === 'auth/email-already-in-use'
          ))
            throw reason;
          result = await sdk.signInWithEmailAndPassword(auth, address, password);
          resumeEmailSignup = true;
        }
      } else {
        result = await sdk.signInWithEmailAndPassword(auth, address, password);
      }
      setPassword('');
      await finish(result.user, { resumeEmailSignup, emailPassword: true });
    });
  }

  const register = (event: FormEvent) => {
    event.preventDefault();
    void perform(async () => {
      if (!firebaseUser) return;
      const signupProof = signupGitHubProof.current;
      const githubAccessToken =
        signupProof && signupProof.expiresAt > Date.now() ? signupProof.token : undefined;
      const body = FirebaseExchangeSchema.safeParse({
        idToken: await firebaseUser.getIdToken(true),
        githubAccessToken,
        intent: 'SIGNUP',
        displayName: displayName.trim(),
        acceptTerms,
        termsVersion: TERMS_VERSION,
        locale,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (!body.success) {
        setError('VALIDATION_FAILED');
        return;
      }
      const { data, error, response } = await api.POST('/auth/firebase', { body: body.data });
      if (!data && authErrorCode(error, 'GENERIC') === 'AUTH_EMAIL_NOT_VERIFIED') {
        await sendVerification(firebaseUser);
        return;
      }
      if (!data) {
        if (
          response &&
          response.status >= 400 &&
          response.status < 500 &&
          ![408, 429].includes(response.status)
        ) {
          clearSignupProof();
        }
        throw error;
      }
      clearSignupProof();
      const { sdk, openFirebase } = await loadFirebase();
      await sdk.signOut(await openFirebase());
      setSession({
        accessToken: data.accessToken,
        accessTokenExpiresAt: data.accessTokenExpiresAt,
        userId: data.user.id,
      });
      router.replace(
        data.user.status === 'PENDING_DELETION'
          ? APP_ROUTES.SETTINGS_PRIVACY
          : data.user.onboarding.completed
            ? APP_ROUTES.DASHBOARD
            : APP_ROUTES.ONBOARDING,
      );
    });
  };

  if (reauth && (!firebaseBrowserEnabled() || !appSession))
    return <p role="status">{t('sessionRequired')}</p>;

  const accountConflict = error === PROVIDER_ACCOUNT_CONFLICT || error === 'AUTH_EMAIL_TAKEN';

  return (
    <div className="grid gap-4">
      <h1 className="text-3xl font-semibold">
        {t(
          reauth
            ? 'deleteTitle'
            : signup || firebaseUser
              ? 'registerTitle'
              : forgot
                ? 'forgotTitle'
                : 'loginTitle',
        )}
      </h1>
      {notice && <p role="status">{t(notice)}</p>}
      {error && error !== 'policyRejected' && (
        <p role="alert">
          {accountConflict
            ? t('accountSignInConflict')
            : tError(tError.has(error) ? error : 'GENERIC')}
        </p>
      )}
      {proof ? (
        <PillButton
          disabled={busy}
          onClick={() =>
            void perform(async () => {
              const { error } = await api.POST('/users/me/deletion/firebase', { body: { proof } });
              setProof('');
              if (error) throw error;
              router.replace(APP_ROUTES.SETTINGS_PRIVACY);
            })
          }
        >
          {t('deleteConfirm')}
        </PillButton>
      ) : firebaseUser ? (
        <form onSubmit={register} className="grid gap-3">
          <label className="grid gap-1">
            {t('displayName')}
            <input
              className={inputStyle}
              required
              minLength={2}
              maxLength={50}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </label>
          <label className="flex gap-2">
            <input
              type="checkbox"
              required
              checked={acceptTerms}
              onChange={(event) => setAcceptTerms(event.target.checked)}
            />
            {t('terms')}
            <Link href="/terms" target="_blank" rel="noopener noreferrer" className="underline">
              {t('readTerms')}
            </Link>
          </label>
          <PillButton type="submit" disabled={busy || !acceptTerms}>
            {t('createAccount')}
          </PillButton>
        </form>
      ) : (
        <>
          <form onSubmit={submit} className="grid gap-3">
            <label className="grid gap-1">
              {t('email')}
              <input
                className={inputStyle}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            {signup && !finishing ? (
              <FirebasePasswordField
                value={password}
                rejected={error === 'policyRejected'}
                onChange={(value) => {
                  setPassword(value);
                  if (error === 'policyRejected') setError('');
                }}
              />
            ) : !forgot ? (
              <label className="grid gap-1">
                {t('password')}
                <input
                  className={inputStyle}
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
            ) : null}
            {!forgot && !reauth ? (
              <Link
                href={APP_ROUTES.FORGOT_PASSWORD}
                className="justify-self-end text-sm underline"
              >
                {t('forgotLink')}
              </Link>
            ) : null}
            <PillButton type="submit" disabled={busy}>
              {t(forgot ? 'resetSend' : signup ? 'continueEmail' : 'signIn')}
            </PillButton>
          </form>
          {!forgot && (
            <>
              <div
                aria-hidden="true"
                className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
              >
                {t('or')}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <PillButton
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void perform(async () => (await loadFirebase()).providerRedirect('google'))
                  }
                >
                  {t('google')}
                </PillButton>
                <PillButton
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void perform(async () => (await loadFirebase()).providerRedirect('github'))
                  }
                >
                  {t('github')}
                </PillButton>
              </div>
            </>
          )}
        </>
      )}
      {!reauth && (
        <nav className="flex flex-wrap gap-3 text-sm underline">
          {route === 'login' && !firebaseUser && (
            <Link href={APP_ROUTES.REGISTER}>{t('registerTitle')}</Link>
          )}
          {route !== 'login' && <Link href={APP_ROUTES.LOGIN}>{t('loginTitle')}</Link>}
        </nav>
      )}
    </div>
  );
}

function FirebaseEmailAction({
  mode,
  code,
}: {
  mode: 'verifyEmail' | 'resetPassword';
  code: string | null;
}) {
  const t = useTranslations('auth.firebase');
  const [password, setPassword] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error' | 'policyRejected'>('idle');
  const reset = mode === 'resetPassword';
  async function apply(event: FormEvent) {
    event.preventDefault();
    if (!code || state === 'busy') return;
    if (reset && !RegisterSchema.shape.password.safeParse(password).success) {
      setState('policyRejected');
      return;
    }
    setState('busy');
    try {
      const { sdk, openFirebase } = await loadFirebase();
      const auth = await openFirebase();
      if (reset) await sdk.confirmPasswordReset(auth, code, password);
      else await sdk.applyActionCode(auth, code);
      setPassword('');
      window.history.replaceState(null, '', window.location.pathname + '?mode=' + mode);
      setState('done');
    } catch (reason) {
      setState(reset && passwordPolicyRejected(reason) ? 'policyRejected' : 'error');
    }
  }
  return (
    <div className="grid gap-3">
      <h1 className="text-3xl font-semibold">{t(reset ? 'resetTitle' : 'verifyTitle')}</h1>
      {state === 'done' ? (
        <>
          <p role="status">{t(reset ? 'resetDone' : 'verifyDone')}</p>
          <Link href={reset ? APP_ROUTES.LOGIN : APP_ROUTES.REGISTER} className="underline">
            {t(reset ? 'loginTitle' : 'createAccount')}
          </Link>
        </>
      ) : (
        <>
          {(!code || state === 'error') && <p role="alert">{t('actionError')}</p>}
          <form className="grid gap-3" onSubmit={(event) => void apply(event)}>
            {reset && (
              <FirebasePasswordField
                value={password}
                rejected={state === 'policyRejected'}
                onChange={(value) => {
                  setPassword(value);
                  if (state === 'policyRejected') setState('idle');
                }}
              />
            )}
            <PillButton type="submit" disabled={!code || state === 'busy'}>
              {t(reset ? 'resetTitle' : 'verifyTitle')}
            </PillButton>
          </form>
          <Link
            href={reset ? APP_ROUTES.FORGOT_PASSWORD : APP_ROUTES.REGISTER}
            className="underline"
          >
            {t(reset ? 'forgotTitle' : 'registerTitle')}
          </Link>
        </>
      )}
    </div>
  );
}
