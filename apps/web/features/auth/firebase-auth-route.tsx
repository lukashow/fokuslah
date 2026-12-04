'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { APP_ROUTES, TERMS_VERSION } from '@fokuslah/shared';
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
import { authErrorCode } from './hooks';

type Route = 'login' | 'register' | 'forgot' | 'verify';
const loadFirebase = () => import('./firebase-client');
const inputStyle = 'rounded-control border bg-background px-3 py-2';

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
  const [notice, setNotice] = useState<'verificationSent' | 'resetSent'>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const handledReturn = useRef(false);
  const signup = route === 'register';
  const forgot = route === 'forgot';

  const finish = useCallback(
    async (user: FirebaseUser) => {
      if (!user.emailVerified && !reauth) {
        const { sdk, openFirebase } = await loadFirebase();
        try {
          await sdk.sendEmailVerification(user);
          setNotice('verificationSent');
          setFirebaseUser(undefined);
        } finally {
          await sdk.signOut(await openFirebase());
        }
        return;
      }
      if (signup) {
        setDisplayName(user.displayName?.slice(0, 50) ?? '');
        setFirebaseUser(user);
        return;
      }
      const { sdk, openFirebase } = await loadFirebase();
      const idToken = await user.getIdToken(true);
      if (reauth) {
        if (!appSession) throw new Error('First-party session required');
        const { data, error } = await api.POST('/auth/firebase/deletion-proof', {
          body: { idToken },
        });
        await sdk.signOut(await openFirebase());
        if (!data) throw error;
        setProof(data.proof);
        return;
      }
      const { data, error } = await api.POST('/auth/firebase', {
        body: { idToken, intent: 'LOGIN' },
      });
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
    [signup, reauth, appSession, router, setSession, next, locale],
  );

  useEffect(() => {
    if (!firebaseBrowserEnabled() || forgot || (reauth && !appSession)) return;
    let mounted = true;
    void loadFirebase()
      .then(({ returnedUser }) => returnedUser())
      .then(async (user) => {
        if (mounted && user && !handledReturn.current) {
          handledReturn.current = true;
          await finish(user);
        }
      })
      .catch((reason: unknown) => {
        if (mounted) setError(authErrorCode(reason, 'GENERIC'));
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
      setError(authErrorCode(reason, 'GENERIC'));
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
        setError('VALIDATION_FAILED');
        return;
      }
      const result =
        signup && !finishing
          ? await sdk.createUserWithEmailAndPassword(auth, email.trim(), password)
          : await sdk.signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword('');
      await finish(result.user);
    });
  }

  const register = (event: FormEvent) => {
    event.preventDefault();
    void perform(async () => {
      if (!firebaseUser) return;
      const body = FirebaseExchangeSchema.safeParse({
        idToken: await firebaseUser.getIdToken(true),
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
      const { data, error } = await api.POST('/auth/firebase', { body: body.data });
      if (!data) throw error;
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

  return (
    <div className="grid gap-4">
      <h1 className="text-3xl font-semibold">
        {t(
          reauth ? 'deleteTitle' : signup ? 'registerTitle' : forgot ? 'forgotTitle' : 'loginTitle',
        )}
      </h1>
      {notice && <p role="status">{t(notice)}</p>}
      {error && <p role="alert">{tError(tError.has(error) ? error : 'GENERIC')}</p>}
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
            <Link
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {t('readTerms')}
            </Link>
          </label>
          <PillButton type="submit" disabled={busy || !acceptTerms}>
            {t('createAccount')}
          </PillButton>
        </form>
      ) : (
        <>
          {!forgot && (
            <div className="flex flex-wrap gap-2">
              <PillButton
                disabled={busy}
                onClick={() =>
                  void perform(async () => (await loadFirebase()).providerRedirect('google'))
                }
              >
                {t('google')}
              </PillButton>
              <PillButton
                disabled={busy}
                onClick={() =>
                  void perform(async () => (await loadFirebase()).providerRedirect('github'))
                }
              >
                {t('github')}
              </PillButton>
            </div>
          )}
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
            {!forgot && (
              <label className="grid gap-1">
                {t('password')}
                <input
                  className={inputStyle}
                  type="password"
                  required
                  autoComplete={signup && !finishing ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
            )}
            <PillButton type="submit" disabled={busy}>
              {t(forgot ? 'resetSend' : signup && !finishing ? 'sendVerification' : 'signIn')}
            </PillButton>
          </form>
        </>
      )}
      {!reauth && (
        <nav className="flex flex-wrap gap-3 text-sm underline">
          {route === 'login' && (
            <>
              <Link href={APP_ROUTES.REGISTER}>{t('registerTitle')}</Link>
              <Link href={APP_ROUTES.FORGOT_PASSWORD}>{t('forgotTitle')}</Link>
              <Link href={APP_ROUTES.LOGIN + '?legacy=1'}>{t('legacyLogin')}</Link>
            </>
          )}
          {route === 'forgot' && (
            <Link href={APP_ROUTES.FORGOT_PASSWORD + '?legacy=1'}>{t('legacyReset')}</Link>
          )}
          {signup && !finishing && (
            <Link href={APP_ROUTES.REGISTER + '?finish=1'}>{t('finishSignup')}</Link>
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
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const reset = mode === 'resetPassword';
  async function apply(event: FormEvent) {
    event.preventDefault();
    if (!code || state === 'busy') return;
    if (reset && !RegisterSchema.shape.password.safeParse(password).success) {
      setState('error');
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
    } catch {
      setState('error');
    }
  }
  return (
    <div className="grid gap-3">
      <h1 className="text-3xl font-semibold">{t(reset ? 'resetTitle' : 'verifyTitle')}</h1>
      {state === 'done' ? (
        <>
          <p role="status">{t(reset ? 'resetDone' : 'verifyDone')}</p>
          <Link
            href={reset ? APP_ROUTES.LOGIN : APP_ROUTES.REGISTER + '?finish=1'}
            className="underline"
          >
            {t(reset ? 'loginTitle' : 'createAccount')}
          </Link>
        </>
      ) : (
        <>
          {(!code || state === 'error') && <p role="alert">{t('actionError')}</p>}
          <form className="grid gap-3" onSubmit={(event) => void apply(event)}>
            {reset && (
              <label className="grid gap-1">
                {t('password')}
                <input
                  className={inputStyle}
                  required
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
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
