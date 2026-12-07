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
  firebaseAccountLinkingEnabled,
  emailSignInEnabled,
  firebaseAuthEmulatorUrl,
  firebaseBrowserEnabled,
  firebaseLoginTarget,
  isAuthUiPreview,
  mailboxLinkingEnabled,
  passwordSignInOptionEnabled,
} from '@/lib/firebase-auth-boundary';
import { useAuthStore } from '@/providers/auth-provider';
import { Link, useRouter } from '@/i18n/navigation';
import { ForgotPasswordForm } from './forgot-password-form';
import { LoginForm } from './login-form';
import { FirebaseLinking } from './firebase-linking';
import { RegisterForm } from './register-form';
import { VerifyEmailPanel } from './verify-email-panel';
import type { FirebaseUser } from './firebase-client';
import { FirebasePasswordField } from './firebase-password-field';
import { EmailAction } from './email-action';
import { authErrorCode } from './hooks';
import { AuthPasswordInput, authInputClass as inputStyle } from './auth-password-input';
import { AuthErrorAlert } from './auth-error-alert';
import { useEmailWaiting } from './use-email-waiting';
import { authDestination, type VerifiedSignup } from './complete-email-verification';
import {
  clearPendingVerification,
  emailActionSettings,
  rememberPendingVerification,
  VERIFICATION_TTL,
} from './pending-email-verification';
import { AuthProgress } from './auth-progress';
import { beginMailboxSocial } from './mailbox-linking';
import { useMailboxSessionResume } from './use-mailbox-session-resume';
import { authSecondaryLinkClass } from './auth-action-styles';
import {
  clearOAuthReturn,
  hasOAuthReturn,
  oauthReturnProvider,
  rememberOAuthReturn,
} from './oauth-return';
import {
  clearRedirectAttempt,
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
  /** The credential came from the email/password form, not a provider redirect. */
  emailPassword?: boolean;
  existingPasswordOnly?: boolean;
};
const loadFirebase = () => import('./firebase-client');
const PROVIDER_ACCOUNT_CONFLICT = 'auth/account-exists-with-different-credential';

function invalidEmailCredentials(error: unknown) {
  return [
    'auth/wrong-password',
    'auth/user-not-found',
    'auth/invalid-credential',
    'auth/invalid-login-credentials',
  ].includes(credentialErrorCode(error));
}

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
    route === 'login' &&
    !reauth &&
    params.get('link') === '1' &&
    firebaseAccountLinkingEnabled()
  ) {
    return <FirebaseLinking requestedMethod={params.get('method')} />;
  }
  if (!firebase && !reauth) {
    if (route === 'register') return <RegisterForm />;
    if (route === 'forgot') return <ForgotPasswordForm />;
    if (route === 'verify') return <VerifyEmailPanel />;
    return <LoginForm />;
  }
  if (route === 'verify') {
    if (mode !== 'verifyEmail' && mode !== 'resetPassword') return <VerifyEmailPanel />;
    if (mode === 'resetPassword') return <EmailAction initialReset />;
    return <LegacyFirebaseVerification code={params.get('oobCode')} />;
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
  const tLink = useTranslations('auth.linking');
  const tError = useTranslations('errors');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const setSession = useAuthStore((state) => state.setSession);
  const appSession = useAuthStore((state) => state.session);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordSelected, setPasswordSelected] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [setup, setSetup] = useState<VerifiedSignup>();
  const pendingSetup = useRef<VerifiedSignup>(undefined);
  const firebaseUser = setup?.signupUser;
  const [proof, setProof] = useState('');
  const [notice, setNotice] = useState<
    | 'verificationSent'
    | 'resetSent'
    | 'githubEmailRequired'
    | 'mailboxRequested'
    | 'emailSignInRequested'
  >();
  const tMailbox = useTranslations('auth.mailboxLinking');
  const tEmailSignIn = useTranslations('auth.emailSignIn');
  useMailboxSessionResume(
    (notice === 'mailboxRequested' || notice === 'emailSignInRequested') &&
      !reauth &&
      route !== 'forgot',
  );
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
      const abandoned = pendingSetup.current;
      if (abandoned) {
        pendingSetup.current = undefined;
        clearPendingVerification();
        void signOutAbandonedUser(abandoned.signupUser).catch(() => undefined);
      }
      window.removeEventListener('pagehide', cancelVerification);
    };
  }, [cancelVerification]);
  const disabled = busy || restoring;
  const signupGitHubProof = useRef<{ token: string; expiresAt: number }>(undefined);
  const signupProofTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const signup = route === 'register';
  const forgot = route === 'forgot';
  const emailFirstLogin = route === 'login' && !reauth && emailSignInEnabled();
  const showPasswordOption = emailFirstLogin && passwordSignInOptionEnabled();
  const existingPasswordOnly = showPasswordOption && passwordSelected;
  const [showReturn, setShowReturn] = useState(false);
  const [signupNavigating, setSignupNavigating] = useState(false);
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
  const clearSignupProof = useCallback(() => {
    signupGitHubProof.current = undefined;
    if (signupProofTimer.current !== undefined) clearTimeout(signupProofTimer.current);
    signupProofTimer.current = undefined;
  }, []);
  useEffect(() => clearSignupProof, [clearSignupProof]);

  const prepareSignup = useCallback(
    (user: FirebaseUser, githubAccessToken?: string, expiresAt = Date.now() + VERIFICATION_TTL) => {
      clearSignupProof();
      if (githubAccessToken) {
        signupGitHubProof.current = { token: githubAccessToken, expiresAt };
        signupProofTimer.current = setTimeout(
          clearSignupProof,
          Math.max(0, expiresAt - Date.now()),
        );
      }
      setAcceptTerms(false);
      setDisplayName('');
      const pending = { signupUser: user, expiresAt };
      pendingSetup.current = pending;
      setSetup(pending);
    },
    [clearSignupProof],
  );
  const prepareVerifiedSignup = useCallback(
    (verified: VerifiedSignup) => prepareSignup(verified.signupUser, undefined, verified.expiresAt),
    [prepareSignup],
  );
  const { waiting, setWaiting, waitingError, cancel, retry } = useEmailWaiting(
    !reauth && !forgot && !isAuthUiPreview(),
    settleSession,
    prepareVerifiedSignup,
  );
  const discardSetup = useCallback(() => {
    const abandoned = pendingSetup.current;
    if (!abandoned) return;
    pendingSetup.current = undefined;
    clearPendingVerification();
    clearSignupProof();
    cancelVerification();
    setSetup(undefined);
    void signOutAbandonedUser(abandoned.signupUser).catch(() => undefined);
  }, [cancelVerification, clearSignupProof]);
  useEffect(() => {
    if (!setup) return;
    const timer = window.setTimeout(
      () => {
        if (pendingSetup.current !== setup) return;
        discardSetup();
        setError('setupExpired');
      },
      Math.max(0, setup.expiresAt - Date.now()),
    );
    const onPageHide = () => discardSetup();
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [discardSetup, setup]);

  const sendVerification = useCallback(
    async (user: FirebaseUser, submission?: VerificationAttempt) => {
      const attempt = submission ?? beginVerification();
      if (attempt.isActive()) {
        pendingSetup.current = undefined;
        clearSignupProof();
        clearPendingVerification();
      }
      try {
        const { sdk, openFirebase } = await loadFirebase();
        const auth = await openFirebase();
        let pending: ReturnType<typeof rememberPendingVerification>;
        try {
          if (!attempt.isActive()) return;
          auth.languageCode = locale;
          const dispatchedAt = Date.now();
          await sdk.sendEmailVerification(user, emailActionSettings(locale, 'verifyEmail'));
          if (!attempt.isActive()) return;
          pending = rememberPendingVerification(user.uid, dispatchedAt);
          setWaiting(pending);
          setNotice('verificationSent');
        } finally {
          if (attempt.isActive()) setSetup(undefined);
          // Abandon only the SDK session that started this attempt, not a newer sign-in.
          if (!pending && auth.currentUser === user) await sdk.signOut(auth);
        }
      } finally {
        if (!submission) attempt.release();
      }
    },
    [beginVerification, clearSignupProof, locale, setWaiting],
  );

  const submitSignup = useCallback(
    async (
      setup: VerifiedSignup,
      name: string,
      accepted: boolean,
      githubAccessToken?: string,
      attempt?: VerificationAttempt,
    ) => {
      const user = setup.signupUser;
      const { sdk, openFirebase } = await loadFirebase();
      const auth = await openFirebase();
      const isCurrent = () =>
        attempt?.isActive() &&
        pendingSetup.current === setup &&
        setup.expiresAt > Date.now() &&
        auth.currentUser === user;
      if (!isCurrent()) return;
      const idToken = await user.getIdToken(true);
      if (!isCurrent()) return;
      const body = FirebaseExchangeSchema.safeParse({
        idToken,
        githubAccessToken,
        intent: 'SIGNUP',
        displayName: name,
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
        await sendVerification(user, attempt);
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
      pendingSetup.current = undefined;
      clearPendingVerification();
      clearSignupProof();
      try {
        if (auth.currentUser === user) await sdk.signOut(auth);
      } catch {
        // The app session was already issued; do not retry signup on SDK cleanup failure.
      }
      if (!attempt?.isActive()) return;
      setSignupNavigating(true);
      setSetup(undefined);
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
        emailPassword,
        existingPasswordOnly,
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
        if (existingPasswordOnly) {
          await signOutAbandonedUser(user);
          setError('auth/invalid-credential');
          return;
        }
        await sendVerification(user, verificationAttempt);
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
      if (verificationAttempt && !verificationAttempt.isActive()) return signOutAbandonedUser(user);
      if (!data) {
        const code = authErrorCode(error, 'GENERIC');
        if (githubAccessToken && code === 'AUTH_EMAIL_NOT_VERIFIED') {
          await sendVerification(user, verificationAttempt);
          return;
        }
        // Neither provider return nor verified credentials supply current Terms consent.
        if (
          !existingPasswordOnly &&
          code === 'AUTH_FIREBASE_SIGNUP_REQUIRED' &&
          (emailPassword || socialProvider)
        ) {
          prepareSignup(user, githubAccessToken);
          return;
        }
      }
      await sdk.signOut(await openFirebase());
      if (!data) {
        const code = authErrorCode(error, 'GENERIC');
        if (existingPasswordOnly && code === 'AUTH_FIREBASE_SIGNUP_REQUIRED') {
          setError('auth/invalid-credential');
          return;
        }
        if (
          socialProvider &&
          mailboxLinkingEnabled() &&
          (code === 'AUTH_EMAIL_TAKEN' || code === 'AUTH_INVALID_CREDENTIALS')
        ) {
          clearOAuthReturn();
          await beginMailboxSocial(socialProvider === 'github' ? 'github.com' : 'google.com');
          return;
        }
        throw error;
      }
      setSession({
        accessToken: data.accessToken,
        accessTokenExpiresAt: data.accessTokenExpiresAt,
        userId: data.user.id,
      });
      const target = firebaseLoginTarget(next, locale);
      router.replace(
        data.user.status === 'PENDING_DELETION'
          ? APP_ROUTES.SETTINGS_PRIVACY
          : target?.startsWith('/android-handoff')
            ? target
            : data.user.onboarding.completed
              ? (target ?? APP_ROUTES.DASHBOARD)
              : APP_ROUTES.ONBOARDING,
      );
    },
    [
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
        takeSocialSignup();
        const attempt = reauth ? undefined : beginVerification();
        try {
          await finish(result.user, {
            githubAccessToken: firebase.githubEmailToken(result),
            socialProvider,
            verificationAttempt: attempt,
          });
        } finally {
          attempt?.release();
        }
      })
      .catch(async (reason: unknown) => {
        if (mounted) {
          takeSocialSignup();
          const provider = oauthReturnProvider();
          if (
            !reauth &&
            mailboxLinkingEnabled() &&
            provider &&
            credentialErrorCode(reason) === PROVIDER_ACCOUNT_CONFLICT
          ) {
            clearOAuthReturn();
            try {
              await beginMailboxSocial(provider === 'github' ? 'github.com' : 'google.com');
              return;
            } catch {
              if (mounted) setError('GENERIC');
              return;
            }
          }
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
  }, [appSession, beginVerification, finish, forgot, reauth, signup]);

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
      const requestEmailSignIn = async () => {
        const { error } = await api.POST('/auth/firebase/email/start', {
          body: { email: email.trim() },
        });
        if (error) throw error;
        if (!attempt || attempt.isActive()) {
          setPassword('');
          setNotice('emailSignInRequested');
        }
      };
      if (emailFirstLogin && !existingPasswordOnly) {
        await requestEmailSignIn();
        return;
      }
      const { sdk, openFirebase } = await loadFirebase();
      const auth = await openFirebase();
      if (attempt && !attempt.isActive()) return;
      auth.languageCode = locale;
      if (forgot) {
        try {
          await sdk.sendPasswordResetEmail(
            auth,
            email.trim(),
            emailActionSettings(locale, 'resetPassword'),
          );
        } catch (reason) {
          if (!['auth/user-not-found', 'auth/user-disabled'].includes(credentialErrorCode(reason)))
            throw reason;
        }
        setNotice('resetSent');
        return;
      }
      const registration = signup && !finishing;
      const validNewPassword = RegisterSchema.shape.password.safeParse(password).success;
      const address = email.trim();
      const requestMailboxPassword = async (reason: unknown) => {
        if (
          reauth ||
          !mailboxLinkingEnabled() ||
          !firebaseAuthEmulatorUrl() ||
          !invalidEmailCredentials(reason) ||
          (attempt && !attempt.isActive())
        )
          return false;
        const result = await api.POST('/auth/firebase/mailbox/start', {
          body: { method: 'password', email: address },
        });
        if (result.error) return false;
        if (!attempt || attempt.isActive()) {
          setPassword('');
          setNotice('mailboxRequested');
        }
        return true;
      };
      let result: Awaited<ReturnType<typeof sdk.signInWithEmailAndPassword>>;
      if (registration && validNewPassword) {
        try {
          result = await sdk.createUserWithEmailAndPassword(auth, address, password);
        } catch (reason) {
          if (attempt && !attempt.isActive()) return;
          // An email collision is not proof of ownership. Authenticate it without
          // leaking the collision if the password is wrong.
          if (credentialErrorCode(reason) !== 'auth/email-already-in-use') throw reason;
          if (emailSignInEnabled()) {
            await requestEmailSignIn();
            return;
          }
          try {
            result = await sdk.signInWithEmailAndPassword(auth, address, password);
          } catch (signInError) {
            if (await requestMailboxPassword(signInError)) return;
            throw signInError;
          }
        }
      } else {
        try {
          result = await sdk.signInWithEmailAndPassword(auth, address, password);
        } catch (reason) {
          if (attempt && !attempt.isActive()) return;
          if (!existingPasswordOnly && (await requestMailboxPassword(reason))) return;
          if (!registration || !invalidEmailCredentials(reason)) throw reason;
          setError('policyRejected');
          return;
        }
      }
      if (attempt && !attempt.isActive()) {
        if (auth.currentUser === result.user) await sdk.signOut(auth);
        return;
      }
      setPassword('');
      await finish(result.user, {
        emailPassword: true,
        existingPasswordOnly,
        verificationAttempt: attempt,
      });
    }, !reauth && !forgot);
  }

  const register = (event: FormEvent) => {
    event.preventDefault();
    void perform(async (attempt) => {
      if (!setup || !acceptTerms) return;
      const name = RegisterSchema.shape.displayName.safeParse(displayName.trim());
      if (!name.success) {
        setError('invalidDisplayName');
        return;
      }
      const saved = signupGitHubProof.current;
      const githubAccessToken = saved && saved.expiresAt > Date.now() ? saved.token : undefined;
      await submitSignup(setup, name.data, acceptTerms, githubAccessToken, attempt);
    }, true);
  };

  function startSocial(provider: SocialProvider) {
    void perform(async () => {
      const { providerRedirect } = await loadFirebase();
      takeSocialSignup();
      clearRedirectAttempt();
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

  if (signupNavigating || (firebaseUser && busy))
    return <AuthProgress label={t('creatingAccount')} />;

  if (showReturn && restoring) return <AuthProgress label={t('signingIn')} />;

  if (notice === 'emailSignInRequested' || (waiting && emailSignInEnabled()))
    return (
      <div className="mx-auto grid w-full max-w-[420px] gap-4 text-center">
        <h1 className="text-3xl font-semibold">{t('waitingTitle')}</h1>
        <p role="status">{tEmailSignIn('waiting')}</p>
        <PillButton
          variant="outline"
          onClick={() => {
            if (waiting) {
              cancelVerification();
              cancel();
            }
            setNotice(undefined);
          }}
        >
          {t('cancelVerification')}
        </PillButton>
      </div>
    );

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
              : firebaseUser
                ? 'finishAccountSetup'
                : signup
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
      {notice && !waitingError && (
        <p role="status">{notice === 'mailboxRequested' ? tMailbox('requested') : t(notice)}</p>
      )}
      {waitingError === 'verificationExpired' && !busy && <p role="status">{t(waitingError)}</p>}
      {error && error !== 'policyRejected' && (
        <AuthErrorAlert>
          {accountConflict
            ? t('accountSignInConflict')
            : error === 'invalidDisplayName' || error === 'setupExpired'
              ? t(error)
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
      {route === 'login' &&
      !reauth &&
      !mailboxLinkingEnabled() &&
      firebaseAccountLinkingEnabled() &&
      (accountConflict || credentialError === 'emailTaken') ? (
        <div className="grid gap-2 text-center text-sm">
          <Link
            href={'/login?next=' + encodeURIComponent('/' + locale + '/login?link=1')}
            className={authSecondaryLinkClass}
          >
            {tLink('signInFirst')}
          </Link>
        </div>
      ) : null}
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
              autoComplete="nickname"
              required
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
            disabled={busy || !acceptTerms || !displayName.trim()}
          >
            {t('createAccount')}
          </PillButton>
          <PillButton
            type="button"
            variant="outline"
            className="h-12 w-full rounded-xl"
            onClick={discardSetup}
          >
            {t('cancelSetup')}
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
                  {t(provider)}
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
              {showPasswordOption ? (
                <button
                  type="button"
                  className="justify-self-start rounded-control text-sm font-semibold text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  aria-expanded={existingPasswordOnly}
                  aria-controls={existingPasswordOnly ? 'auth-existing-password' : undefined}
                  onClick={() => {
                    setPassword('');
                    setError('');
                    setPasswordSelected(!existingPasswordOnly);
                  }}
                >
                  {t(existingPasswordOnly ? 'useEmailLink' : 'usePassword')}
                </button>
              ) : null}
              {signup && !finishing ? (
                <FirebasePasswordField
                  value={password}
                  rejected={error === 'policyRejected'}
                  onChange={(value) => {
                    setPassword(value);
                    if (error === 'policyRejected') setError('');
                  }}
                />
              ) : !forgot && (!emailFirstLogin || existingPasswordOnly) ? (
                <AuthPasswordInput
                  id={existingPasswordOnly ? 'auth-existing-password' : undefined}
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
              <PillButton type="submit" className="mt-2 h-12 w-full rounded-xl" disabled={disabled}>
                {t(forgot ? 'resetSend' : signup ? 'createAccount' : 'signIn')}
              </PillButton>
            </fieldset>
          </form>
        </>
      )}
      {!reauth && !firebaseUser && (
        <nav className="flex flex-wrap justify-center gap-x-1.5 text-center text-sm text-muted-foreground">
          {!forgot && t(signup ? 'hasAccount' : 'noAccount')}
          {route === 'login' ? (
            <Link
              className="font-semibold text-foreground underline-offset-2 hover:underline"
              href={APP_ROUTES.REGISTER}
              onNavigate={cancelVerification}
            >
              {t('signupLink')}
            </Link>
          ) : (
            <Link
              className={
                forgot
                  ? authSecondaryLinkClass
                  : 'font-semibold text-foreground underline-offset-2 hover:underline'
              }
              href={APP_ROUTES.LOGIN}
              onNavigate={cancelVerification}
            >
              {t('signIn')}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

function LegacyFirebaseVerification({ code }: { code: string | null }) {
  const t = useTranslations('auth.firebase');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const preview = isAuthUiPreview();
  async function apply(event: FormEvent) {
    event.preventDefault();
    if (preview || !code || state === 'busy') return;
    setState('busy');
    try {
      const { sdk, openFirebase } = await loadFirebase();
      const auth = await openFirebase();
      await sdk.applyActionCode(auth, code);
      window.history.replaceState(null, '', window.location.pathname + '?mode=verifyEmail');
      setState('done');
    } catch {
      setState('error');
    }
  }
  return (
    <div className="grid gap-3">
      <h1 className="text-3xl font-semibold">{t('verifyTitle')}</h1>
      {state === 'done' ? (
        <>
          <p role="status">{t('verifyDone')}</p>
          <Link href={APP_ROUTES.REGISTER} className="underline">
            {t('createAccount')}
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
            <PillButton type="submit" disabled={preview || !code || state === 'busy'}>
              {t('verifyTitle')}
            </PillButton>
          </form>
          <Link href={APP_ROUTES.REGISTER} className="underline">
            {t('registerTitle')}
          </Link>
        </>
      )}
    </div>
  );
}
