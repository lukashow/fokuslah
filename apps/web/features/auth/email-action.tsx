'use client';

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { APP_ROUTES, type Locale } from '@fokuslah/shared';
import { RegisterSchema, type AuthResult } from '@fokuslah/schemas';
import { PillButton } from '@/components/design';
import { api } from '@/lib/api-client';
import { emailActionLocale } from '@/lib/firebase-auth-boundary';
import { getAuthStore } from '@/stores/auth';
import { Link, useRouter } from '@/i18n/navigation';
import { AuthProgress } from './auth-progress';
import { AuthErrorAlert } from './auth-error-alert';
import { FirebasePasswordField } from './firebase-password-field';
import { authDestination, completeEmailVerification } from './complete-email-verification';
import {
  notifyVerification,
  sameVerifiedEmail,
  verificationChannel,
} from './pending-email-verification';

type Action = { mode: 'verifyEmail' | 'resetPassword'; code: string };
type State = 'checking' | 'reset' | 'verified' | 'done' | 'expired' | 'invalid' | 'retry';
const loadFirebase = () => import('./firebase-client');

function readAction(locale: Locale): { action?: Action; locale: Locale } {
  const url = new URL(location.href);
  const mode = url.searchParams.get('mode');
  const code = url.searchParams.get('oobCode');
  const actionLocale = emailActionLocale(
    url.searchParams.get('lang'),
    url.searchParams.get('continueUrl'),
    location.origin,
  );
  history.replaceState(history.state, '', url.pathname);
  return {
    action:
      code && code.length <= 4096 && (mode === 'verifyEmail' || mode === 'resetPassword')
        ? { mode, code }
        : undefined,
    locale: actionLocale ?? locale,
  };
}

function actionError(reason: unknown): State {
  if (typeof reason === 'object' && reason !== null && 'code' in reason) {
    if (reason.code === 'auth/expired-action-code') return 'expired';
    if (reason.code === 'auth/network-request-failed' || reason.code === 'auth/too-many-requests')
      return 'retry';
  }
  return 'invalid';
}

async function applyAction(action: Action) {
  const { sdk, openFirebase } = await loadFirebase();
  const auth = await openFirebase();
  if (action.mode === 'resetPassword') {
    await sdk.verifyPasswordResetCode(auth, action.code);
    return undefined;
  }
  const info = await sdk.checkActionCode(auth, action.code);
  const email = info.data.email;
  if (info.operation !== 'VERIFY_EMAIL' || !email) throw new Error('Invalid email action');
  await sdk.applyActionCode(auth, action.code);
  return email;
}

export function EmailAction() {
  const originalLocale = useLocale() as Locale;
  const [locale, setLocale] = useState(originalLocale);
  const t = useTranslations('auth.firebase');
  const router = useRouter();
  const [state, setState] = useState<State>('checking');
  const [password, setPassword] = useState('');
  const [rejected, setRejected] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetError, setResetError] = useState<State>();
  const [attempt, setAttempt] = useState(0);
  const input = useRef<ReturnType<typeof readAction>>(undefined);
  const task = useRef<{ attempt: number; result: ReturnType<typeof applyAction> }>(undefined);
  const resetBusy = useRef(false);
  const goToSession = useEffectEvent((data: AuthResult, locale: Locale) => {
    getAuthStore().getState().setSession({
      accessToken: data.accessToken,
      accessTokenExpiresAt: data.accessTokenExpiresAt,
      userId: data.user.id,
    });
    router.replace(authDestination(data.user), { locale });
  });

  useEffect(() => {
    const { action, locale } = (input.current ??= readAction(originalLocale));
    queueMicrotask(() => setLocale(locale));
    if (!action) {
      queueMicrotask(() => setState('invalid'));
      return;
    }
    if (task.current?.attempt !== attempt) task.current = { attempt, result: applyAction(action) };
    const abort = new AbortController();
    const channel = verificationChannel();
    let verifiedEmail: string | undefined;
    let restoring = false;
    let routed = false;
    function route(data: AuthResult) {
      if (abort.signal.aborted || routed) return;
      routed = true;
      goToSession(data, locale);
    }
    async function restore(event: MessageEvent<unknown>) {
      if (
        event.data !== 'signed-in' ||
        !verifiedEmail ||
        restoring ||
        routed ||
        abort.signal.aborted
      )
        return;
      restoring = true;
      try {
        const { data } = await api.POST('/auth/refresh', { signal: abort.signal });
        const session = getAuthStore().getState().session;
        if (
          data?.user.firebaseSignIn &&
          data.user.emailVerified &&
          sameVerifiedEmail(data.user.email, verifiedEmail) &&
          (!session || session.userId === data.user.id)
        )
          route(data);
      } catch {
        /* the verified sign-in fallback remains available */
      } finally {
        restoring = false;
      }
    }
    channel?.addEventListener('message', restore);
    void task.current.result.then(
      async (email) => {
        if (abort.signal.aborted) return;
        if (!email) {
          setState('reset');
          return;
        }
        verifiedEmail = email;
        input.current = undefined;
        notifyVerification('verified');
        try {
          const data = await completeEmailVerification(locale, abort.signal, email);
          if (data) route(data);
          else if (!abort.signal.aborted && !routed) setState('verified');
        } catch {
          if (!abort.signal.aborted && !routed) setState('verified');
        }
      },
      (reason: unknown) => {
        if (!abort.signal.aborted) {
          const failure = actionError(reason);
          if (failure !== 'retry') input.current = undefined;
          setState(failure);
        }
      },
    );
    return () => {
      abort.abort();
      channel?.close();
    };
  }, [attempt, originalLocale]);

  async function reset(event: FormEvent) {
    event.preventDefault();
    const action = input.current?.action;
    if (!action || action.mode !== 'resetPassword' || resetBusy.current) return;
    if (!RegisterSchema.shape.password.safeParse(password).success) {
      setRejected(true);
      return;
    }
    resetBusy.current = true;
    setSaving(true);
    setResetError(undefined);
    try {
      const { sdk, openFirebase } = await loadFirebase();
      await sdk.confirmPasswordReset(await openFirebase(), action.code, password);
      input.current = undefined;
      setPassword('');
      setState('done');
    } catch (reason) {
      if (
        typeof reason === 'object' &&
        reason !== null &&
        'code' in reason &&
        ['auth/weak-password', 'auth/password-does-not-meet-requirements'].includes(
          String(reason.code),
        )
      ) {
        setRejected(true);
      } else {
        const failure = actionError(reason);
        if (failure === 'retry') setResetError(failure);
        else {
          input.current = undefined;
          setState(failure);
        }
      }
    } finally {
      resetBusy.current = false;
      setSaving(false);
    }
  }

  if (state === 'checking') return <AuthProgress label={t('checkingAction')} />;
  return (
    <div className="grid gap-4">
      <h1 className="text-3xl font-semibold">
        {t(state === 'reset' || state === 'done' ? 'resetTitle' : 'verifyTitle')}
      </h1>
      {state === 'verified' || state === 'done' ? (
        <p role="status">{t(state === 'done' ? 'resetDone' : 'verifiedContinue')}</p>
      ) : state === 'reset' ? (
        <form className="grid gap-3" onSubmit={(event) => void reset(event)}>
          {resetError && <AuthErrorAlert>{t('actionRetry')}</AuthErrorAlert>}
          <FirebasePasswordField
            value={password}
            rejected={rejected}
            onChange={(value) => {
              setPassword(value);
              setRejected(false);
            }}
          />
          <PillButton type="submit" disabled={saving}>
            {t('resetTitle')}
          </PillButton>
        </form>
      ) : (
        <AuthErrorAlert>
          {t(
            state === 'expired'
              ? 'actionExpired'
              : state === 'retry'
                ? 'actionRetry'
                : 'actionInvalid',
          )}
        </AuthErrorAlert>
      )}
      {state === 'retry' && (
        <PillButton
          onClick={() => {
            setState('checking');
            setAttempt(attempt + 1);
          }}
        >
          {t('retryAction')}
        </PillButton>
      )}
      {state !== 'reset' && (
        <Link href={APP_ROUTES.LOGIN} locale={locale} prefetch={false} className="underline">
          {t('signIn')}
        </Link>
      )}
      {state === 'verified' && (
        <Link
          href={APP_ROUTES.REGISTER + '?finish=1'}
          locale={locale}
          prefetch={false}
          className="underline"
        >
          {t('createAccount')}
        </Link>
      )}
      {['invalid', 'expired'].includes(state) && (
        <Link
          href={APP_ROUTES.FORGOT_PASSWORD}
          locale={locale}
          prefetch={false}
          className="underline"
        >
          {t('forgotTitle')}
        </Link>
      )}
    </div>
  );
}
