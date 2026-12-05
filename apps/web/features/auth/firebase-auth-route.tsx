'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { APP_ROUTES, TERMS_VERSION, hasUsableGitHubEmail } from '@fokuslah/shared';
import { type Locale } from '@fokuslah/shared';
import { FirebaseExchangeSchema, RegisterSchema, type AuthResult } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';
import { PillButton } from '@/components/design';
import { api } from '@/lib/api-client';
import {
  firebaseBrowserEnabled,
  firebaseLoginTarget,
  isAuthUiPreview,
} from '@/lib/firebase-auth-boundary';
import { useAuthStore } from '@/providers/auth-provider';
import { Link, useRouter } from '@/i18n/navigation';
import { ForgotPasswordForm } from './forgot-password-form';
import { LoginForm } from './login-form';
import { RegisterForm } from './register-form';
import { VerifyEmailPanel } from './verify-email-panel';
import type { FirebaseUser } from './firebase-client';
import { FirebasePasswordField } from './firebase-password-field';
import { authErrorCode } from './hooks';
import { AuthPasswordInput, authInputClass as inputStyle } from './auth-password-input';
import { AuthErrorAlert } from './auth-error-alert';
import { useEmailWaiting } from './use-email-waiting';
import { authDestination } from './complete-email-verification';
import {
  clearPendingVerification,
  emailActionSettings,
  rememberPendingVerification,
  type PendingVerification,
} from './pending-email-verification';
import { AuthProgress } from './auth-progress';
import { clearOAuthReturn, hasOAuthReturn, rememberOAuthReturn } from './oauth-return';
import {
  clearRedirectAttempt,
  rememberSocialSignup,
  suggestedDisplayName,
  takeSocialSignup,
  type SocialProvider,
} from './social-signup-intent';

type Route = 'login' | 'register' | 'forgot' | 'verify';
type VerificationAttempt = {
  cancel: () => void;
  isActive: () => boolean;
  release: () => void;
};
type SignInContext = {
  verificationAttempt?: VerificationAttempt;
  githubAccessToken?: string;
  socialProvider?: SocialProvider;
  preapprovedSignup?: boolean;
  resumeEmailSignup?: boolean;
  /** The credential came from the email/password form, not a provider redirect. */
  emailPassword?: boolean;
};
const loadFirebase = () => import('./firebase-client');
const PROVIDER_ACCOUNT_CONFLICT = 'auth/account-exists-with-different-credential';

async function signOutAbandonedUser(user: FirebaseUser) {
  const { sdk, openFirebase } = await loadFirebase();
  const auth = await openFirebase();
  if (auth.currentUser === user) await sdk.signOut(auth);
}

function passwordPolicyRejected(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error.code === 'auth/password-does-not-meet-requirements' ||
      error.code === 'auth/weak-password')
  );
}

const credentialErrors: Readonly<Record<string, string>> = {
  'auth/wrong-password': 'invalidCredential',
  'auth/invalid-credential': 'invalidCredential',
  'auth/invalid-login-credentials': 'invalidCredential',
  AUTH_INVALID_CREDENTIALS: 'invalidCredential',
  'auth/user-not-found': 'invalidCredential',
  'auth/invalid-email': 'invalidEmail',
  'auth/too-many-requests': 'rateLimited',
  RATE_LIMITED: 'rateLimited',
  '429': 'rateLimited',
  'auth/email-already-in-use': 'emailTaken',
  AUTH_EMAIL_TAKEN: 'emailTaken',
  AUTH_EMAIL_NOT_VERIFIED: 'emailNotVerified',
  'auth/network-request-failed': 'network',
  'auth/user-disabled': 'accountDisabled',
  'auth/invalid-api-key': 'configuration',
  'auth/app-not-authorized': 'configuration',
  'auth/unauthorized-domain': 'configuration',
  'auth/operation-not-allowed': 'methodUnavailable',
  'auth/internal-error': 'serviceUnavailable',
  AUTH_FIREBASE_SIGNUP_REQUIRED: 'signupRequired',
};

function credentialErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    if ('status' in error && error.status === 429) return '429';
    if (
      'code' in error &&
      typeof error.code === 'string' &&
      (error.code === PROVIDER_ACCOUNT_CONFLICT || Object.hasOwn(credentialErrors, error.code))
    ) {
      return error.code;
    }
  }
  return authErrorCode(error, 'GENERIC');
}

export function FirebaseAuthRoute({ route }: { route: Route }) {
  const params = useSearchParams();
  const mode = params.get('mode');
  const reauth = route === 'login' && params.get('reauth') === 'delete';
  const firebase = firebaseBrowserEnabled();
  useEffect(() => {
    // The legacy forms bypass the waiting hook. Clean up storage there, too.
    if (!firebase && !reauth) clearPendingVerification();
  }, [firebase, reauth]);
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
      key={reauth ? 'reauth' : route}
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
  const [socialTerms, setSocialTerms] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser>();
  const [proof, setProof] = useState('');
  const [notice, setNotice] = useState<'verificationSent' | 'resetSent' | 'githubEmailRequired'>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(() => route !== 'forgot' && !isAuthUiPreview());
  const actionInFlight = useRef(false);
  const handledReturn = useRef(false);
  const activeRef = useRef(false);
  const verification = useRef<VerificationAttempt>(undefined);
  const cancelVerification = useCallback(() => verification.current?.cancel(), []);
  const beginVerification = useCallback(() => {
    cancelVerification();
    const controller = new AbortController();
    const path = location.pathname;
    const attempt: VerificationAttempt = {
      cancel: () => controller.abort(),
      isActive: () =>
        activeRef.current &&
        verification.current === attempt &&
        !controller.signal.aborted &&
        location.pathname === path,
      release: () => {
        if (verification.current === attempt) verification.current = undefined;
      },
    };
    verification.current = attempt;
    return attempt;
  }, [cancelVerification]);
  useLayoutEffect(() => {
    activeRef.current = true;
    window.addEventListener('pagehide', cancelVerification);
    return () => {
      activeRef.current = false;
      cancelVerification();
      window.removeEventListener('pagehide', cancelVerification);
    };
  }, [cancelVerification]);
  const disabled = busy || restoring;
  const signupGitHubProof = useRef<{ token: string; expiresAt: number }>(undefined);
  const signupProofTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const signup = route === 'register';
  const forgot = route === 'forgot';
  const [showReturn, setShowReturn] = useState(false);
  const settleSession = useCallback(
    (data: AuthResult) => {
      setSession({
        accessToken: data.accessToken,
        accessTokenExpiresAt: data.accessTokenExpiresAt,
        userId: data.user.id,
      });
      router.replace(authDestination(data.user));
    },
    [router, setSession],
  );
  const { waiting, setWaiting, waitingError, cancel, retry } = useEmailWaiting(
    !reauth && !forgot && !isAuthUiPreview(),
    locale,
    settleSession,
  );

  const clearSignupProof = useCallback(() => {
    signupGitHubProof.current = undefined;
    if (signupProofTimer.current !== undefined) clearTimeout(signupProofTimer.current);
    signupProofTimer.current = undefined;
  }, []);
  useEffect(() => clearSignupProof, [clearSignupProof]);

  const sendVerification = useCallback(
    async (
      user: FirebaseUser,
      signupDetails?: PendingVerification['signup'],
      submission?: VerificationAttempt,
    ) => {
      const attempt = submission ?? beginVerification();
      if (attempt.isActive()) {
        clearSignupProof();
        clearPendingVerification();
      }
      try {
        const { sdk, openFirebase } = await loadFirebase();
        const auth = await openFirebase();
        let pending: PendingVerification | undefined;
        try {
          if (!attempt.isActive()) return;
          auth.languageCode = locale;
          const dispatchedAt = Date.now();
          await sdk.sendEmailVerification(user, emailActionSettings(locale));
          if (!attempt.isActive()) return;
          pending = rememberPendingVerification(user.uid, signupDetails, dispatchedAt);
          setWaiting(pending);
          setNotice('verificationSent');
        } finally {
          if (attempt.isActive()) setFirebaseUser(undefined);
          // Abandon only the SDK session that started this attempt, not a newer sign-in.
          if (!pending && auth.currentUser === user) await sdk.signOut(auth);
        }
      } finally {
        if (!submission) attempt.release();
      }
    },
    [beginVerification, clearSignupProof, locale, setWaiting],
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
      setDisplayName(suggestedDisplayName(user.displayName, user.email));
      setAcceptTerms(false);
      setFirebaseUser(user);
    },
    [clearSignupProof],
  );

  const submitSignup = useCallback(
    async (
      user: FirebaseUser,
      name: string,
      accepted: boolean,
      githubAccessToken?: string,
      attempt?: VerificationAttempt,
    ) => {
      const idToken = await user.getIdToken(true);
      if (attempt && !attempt.isActive()) return signOutAbandonedUser(user);
      const body = FirebaseExchangeSchema.safeParse({
        idToken,
        githubAccessToken,
        intent: 'SIGNUP',
        displayName: name.trim(),
        acceptTerms: accepted,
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
        await sendVerification(
          user,
          { displayName: name.trim(), termsVersion: TERMS_VERSION },
          attempt,
        );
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
      setFirebaseUser(undefined);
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
    },
    [clearSignupProof, locale, router, sendVerification, setSession],
  );

  const finish = useCallback(
    async (
      user: FirebaseUser,
      {
        githubAccessToken,
        socialProvider,
        preapprovedSignup,
        resumeEmailSignup,
        emailPassword,
        verificationAttempt,
      }: SignInContext = {},
    ) => {
      if (socialProvider === 'github' && !hasUsableGitHubEmail(user.email)) {
        const { sdk, openFirebase } = await loadFirebase();
        clearSignupProof();
        setNotice('githubEmailRequired');
        await sdk.signOut(await openFirebase());
        return;
      }
      if (!user.emailVerified && !githubAccessToken && !reauth) {
        await sendVerification(user, undefined, verificationAttempt);
        return;
      }
      if (signup && !resumeEmailSignup && !socialProvider) {
        prepareSignup(user, githubAccessToken);
        return;
      }
      const { sdk, openFirebase } = await loadFirebase();
      const idToken = await user.getIdToken(true);
      if (verificationAttempt && !verificationAttempt.isActive()) return signOutAbandonedUser(user);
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
          await sendVerification(user, undefined, verificationAttempt);
          return;
        }
        // An authenticated identity can finish signup; only a separate explicit
        // submission or current pre-redirect registration consent can create it.
        if (
          code === 'AUTH_FIREBASE_SIGNUP_REQUIRED' &&
          (resumeEmailSignup || emailPassword || socialProvider)
        ) {
          prepareSignup(user, githubAccessToken);
          const name = suggestedDisplayName(user.displayName, user.email);
          if (socialProvider && preapprovedSignup && name) {
            await submitSignup(user, name, true, githubAccessToken);
          }
          return;
        }
      }
      await sdk.signOut(await openFirebase());
      if (!data) throw error;
      setSocialTerms(false);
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
      submitSignup,
      clearSignupProof,
    ],
  );

  useLayoutEffect(() => {
    if (hasOAuthReturn() && !forgot && !isAuthUiPreview()) setShowReturn(true);
  }, [forgot]);

  useEffect(() => {
    if (isAuthUiPreview() || !firebaseBrowserEnabled() || forgot || (reauth && !appSession)) return;
    let mounted = true;
    void loadFirebase()
      .then(async (firebase) => {
        const result = await firebase.returnedUser();
        if (!mounted || handledReturn.current) return;
        if (!result) {
          takeSocialSignup();
          return;
        }
        handledReturn.current = true;
        firebase.clearReturnedUser();
        const socialProvider =
          result.providerId === 'github.com'
            ? 'github'
            : result.providerId === 'google.com'
              ? 'google'
              : undefined;
        const preapprovedSignup = takeSocialSignup(signup && !reauth ? socialProvider : undefined);
        await finish(result.user, {
          githubAccessToken: firebase.githubEmailToken(result),
          socialProvider,
          preapprovedSignup,
        });
      })
      .catch((reason: unknown) => {
        if (mounted) {
          takeSocialSignup();
          setError(credentialErrorCode(reason));
        }
      })
      .finally(() => {
        if (mounted) {
          clearRedirectAttempt();
          clearOAuthReturn();
          setShowReturn(false);
          setRestoring(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [appSession, finish, forgot, reauth, signup]);

  async function perform(
    action: (attempt: VerificationAttempt | undefined) => Promise<void>,
    trackSignup = false,
  ) {
    if (disabled || actionInFlight.current) return;
    if (isAuthUiPreview()) {
      setError('previewOnly');
      return;
    }
    actionInFlight.current = true;
    const attempt = trackSignup ? beginVerification() : undefined;
    setBusy(true);
    setError('');
    try {
      await action(attempt);
    } catch (reason) {
      if (attempt && !attempt.isActive()) return;
      setError(
        signup && !finishing && passwordPolicyRejected(reason)
          ? 'policyRejected'
          : credentialErrorCode(reason),
      );
    } finally {
      attempt?.release();
      actionInFlight.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void perform(async (attempt) => {
      const { sdk, openFirebase } = await loadFirebase();
      const auth = await openFirebase();
      if (attempt && !attempt.isActive()) return;
      auth.languageCode = locale;
      if (forgot) {
        try {
          await sdk.sendPasswordResetEmail(auth, email.trim(), emailActionSettings(locale));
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
      const details: PendingVerification['signup'] =
        signup && !finishing
          ? { displayName: displayName.trim(), termsVersion: TERMS_VERSION }
          : undefined;
      if (
        details &&
        (!socialTerms || !RegisterSchema.shape.displayName.safeParse(details.displayName).success)
      ) {
        setError('signupDetailsRequired');
        return;
      }
      const address = email.trim();
      let result: Awaited<ReturnType<typeof sdk.signInWithEmailAndPassword>>;
      let resumeEmailSignup = signup && finishing;
      if (signup && !finishing) {
        try {
          result = await sdk.createUserWithEmailAndPassword(auth, address, password);
        } catch (reason) {
          if (attempt && !attempt.isActive()) return;
          // The same form can finish a previous email signup after verification.
          // The provider must authenticate the original email/password pair first.
          if (!(
            reason instanceof Error &&
            'code' in reason &&
            reason.code === 'auth/email-already-in-use'
          ))
            throw reason;
          try {
            result = await sdk.signInWithEmailAndPassword(auth, address, password);
          } catch (signInError) {
            if (
              [
                'auth/wrong-password',
                'auth/invalid-credential',
                'auth/invalid-login-credentials',
              ].includes(credentialErrorCode(signInError))
            )
              throw reason;
            throw signInError;
          }
          resumeEmailSignup = true;
        }
      } else {
        result = await sdk.signInWithEmailAndPassword(auth, address, password);
      }
      if (attempt && !attempt.isActive()) {
        if (auth.currentUser === result.user) await sdk.signOut(auth);
        return;
      }
      setPassword('');
      if (details && !result.user.emailVerified)
        await sendVerification(result.user, details, attempt);
      else if (details && !resumeEmailSignup)
        await submitSignup(result.user, details.displayName, true, undefined, attempt);
      else
        await finish(result.user, {
          resumeEmailSignup,
          emailPassword: true,
          verificationAttempt: attempt,
        });
    }, signup);
  }

  const register = (event: FormEvent) => {
    event.preventDefault();
    void perform(async () => {
      if (!firebaseUser) return;
      const saved = signupGitHubProof.current;
      const githubAccessToken = saved && saved.expiresAt > Date.now() ? saved.token : undefined;
      await submitSignup(firebaseUser, displayName, acceptTerms, githubAccessToken);
    });
  };

  function startSocial(provider: SocialProvider) {
    void perform(async () => {
      const { providerRedirect } = await loadFirebase();
      rememberSocialSignup(provider, signup && !reauth && socialTerms);
      clearPendingVerification();
      rememberOAuthReturn(provider);
      try {
        await providerRedirect(provider);
      } catch (reason) {
        takeSocialSignup();
        clearRedirectAttempt();
        clearOAuthReturn();
        throw reason;
      }
    });
  }

  if (reauth && (!firebaseBrowserEnabled() || !appSession))
    return <p role="status">{t('sessionRequired')}</p>;

  if (showReturn && restoring) return <AuthProgress label={t('signingIn')} />;

  if (waiting)
    return (
      <div className="grid gap-4">
        <h1 className="text-3xl font-semibold">{t('waitingTitle')}</h1>
        <p role="status">{t('waitingForVerification')}</p>
        {waitingError && <AuthErrorAlert>{t(waitingError)}</AuthErrorAlert>}
        <PillButton onClick={() => retry.current?.()}>{t('checkVerification')}</PillButton>
        <PillButton
          variant="outline"
          onClick={() => {
            cancelVerification();
            cancel();
            setNotice(undefined);
          }}
        >
          {t('cancelVerification')}
        </PillButton>
      </div>
    );

  const accountConflict = error === PROVIDER_ACCOUNT_CONFLICT;
  const credentialError = Object.hasOwn(credentialErrors, error)
    ? credentialErrors[error]
    : undefined;

  return (
    <div className="mx-auto w-full max-w-[420px] space-y-6">
      <header className="space-y-2 text-center">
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
        {!reauth && !forgot && !firebaseUser && (
          <p className="text-sm text-muted-foreground">
            {t(signup ? 'registerSubtitle' : 'loginSubtitle')}
          </p>
        )}
      </header>
      {notice && !waitingError && <p role="status">{t(notice)}</p>}
      {(waitingError === 'verificationExpired' || waitingError === 'signupRequired') && !busy && (
        <p role="status">
          {waitingError === 'signupRequired' ? t('verifiedContinue') : t(waitingError)}{' '}
          {waitingError === 'signupRequired' && (
            <Link href={APP_ROUTES.REGISTER + '?finish=1'}>{t('createAccount')}</Link>
          )}
        </p>
      )}
      {error && error !== 'policyRejected' && (
        <AuthErrorAlert>
          {accountConflict
            ? t('accountSignInConflict')
            : error === 'signupDetailsRequired'
              ? t('signupDetailsRequired')
              : error === 'previewOnly'
                ? t('credentialErrors.previewOnly')
                : credentialError
                  ? t('credentialErrors.' + credentialError)
                  : error !== 'GENERIC' && tError.has(error)
                    ? tError(error)
                    : t(
                        forgot
                          ? 'credentialErrors.resetFailed'
                          : signup || firebaseUser
                            ? 'credentialErrors.signupFailed'
                            : 'credentialErrors.signInFailed',
                      )}
        </AuthErrorAlert>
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
      ) : firebaseUser && !restoring ? (
        <form onSubmit={register} className="grid gap-4">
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
          <PillButton
            type="submit"
            className="h-12 w-full rounded-xl"
            disabled={busy || !acceptTerms}
          >
            {t('createAccount')}
          </PillButton>
        </form>
      ) : (
        <>
          {!forgot && (
            <div className="grid gap-3">
              {(['google', 'github'] as const).map((provider) => (
                <PillButton
                  key={provider}
                  variant="outline"
                  className="h-12 w-full rounded-xl border-border bg-background text-foreground hover:bg-muted/60 dark:border-white/20 dark:bg-white/5 dark:hover:bg-white/10"
                  disabled={disabled}
                  onClick={() => startSocial(provider)}
                >
                  <Icon
                    name={provider === 'google' ? 'brand-google' : 'brand-github'}
                    className="size-5"
                  />
                  {t(
                    signup && socialTerms && !reauth
                      ? provider === 'google'
                        ? 'signupGoogle'
                        : 'signupGithub'
                      : provider,
                  )}
                </PillButton>
              ))}
            </div>
          )}
          {!forgot && (
            <div
              aria-hidden="true"
              className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
            >
              {t('or')}
            </div>
          )}
          <form onSubmit={submit} className="grid gap-4">
            <fieldset disabled={disabled} className="contents">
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
              {signup && !finishing && (
                <label className="grid gap-1">
                  {t('displayName')}
                  <input
                    className={inputStyle}
                    name="displayName"
                    autoComplete="nickname"
                    maxLength={50}
                    required
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                  />
                </label>
              )}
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
                <AuthPasswordInput
                  label={t('password')}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              ) : null}
              {!forgot && !reauth && !signup ? (
                <Link
                  href={APP_ROUTES.FORGOT_PASSWORD}
                  onNavigate={cancelVerification}
                  className="justify-self-end text-sm font-medium text-foreground underline underline-offset-2"
                >
                  {t('forgotLink')}
                </Link>
              ) : null}
              {signup && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={socialTerms}
                      disabled={busy}
                      onChange={(event) => setSocialTerms(event.target.checked)}
                    />
                    {t('socialTerms')}
                  </label>
                  <Link
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    {t('readTerms')}
                  </Link>
                </div>
              )}
              <PillButton type="submit" className="mt-2 h-12 w-full rounded-xl" disabled={disabled}>
                {t(forgot ? 'resetSend' : signup ? 'createAccount' : 'signIn')}
              </PillButton>
            </fieldset>
          </form>
        </>
      )}
      {!reauth && (
        <nav className="flex flex-wrap justify-center gap-x-1.5 text-center text-sm text-muted-foreground">
          {!firebaseUser && !forgot && t(signup ? 'hasAccount' : 'noAccount')}
          {route === 'login' && !firebaseUser ? (
            <Link
              className="font-semibold text-foreground underline-offset-2 hover:underline"
              href={APP_ROUTES.REGISTER}
              onNavigate={cancelVerification}
            >
              {t('signupLink')}
            </Link>
          ) : route !== 'login' ? (
            <Link
              className="font-semibold text-foreground underline-offset-2 hover:underline"
              href={APP_ROUTES.LOGIN}
              onNavigate={cancelVerification}
            >
              {t('signIn')}
            </Link>
          ) : null}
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
  const preview = isAuthUiPreview();
  async function apply(event: FormEvent) {
    event.preventDefault();
    if (preview || !code || state === 'busy') return;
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
          {preview ? (
            <AuthErrorAlert>{t('credentialErrors.previewOnly')}</AuthErrorAlert>
          ) : (
            (!code || state === 'error') && <AuthErrorAlert>{t('actionError')}</AuthErrorAlert>
          )}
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
            <PillButton type="submit" disabled={preview || !code || state === 'busy'}>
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
