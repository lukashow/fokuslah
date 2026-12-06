'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api-client';
import {
  AUTH_LINKING_REFRESH_CHANNEL,
  firebaseAuthEmulatorUrl,
} from '@/lib/firebase-auth-boundary';
import { RegisterSchema } from '@fokuslah/schemas';
import { Link, useRouter } from '@/i18n/navigation';
import { getAuthStore } from '@/stores/auth';
import { authDestination, authHint } from './complete-email-verification';
import { notifyMailboxSessionReady, useMailboxSessionResume } from './use-mailbox-session-resume';
import { authSecondaryLinkClass } from './auth-action-styles';
import { AuthErrorAlert } from './auth-error-alert';
import { FirebasePasswordField } from './firebase-password-field';

const methods = ['google.com', 'github.com'] as const;
type Method = (typeof methods)[number];
const provider = {
  'google.com': {
    origin: 'https://accounts.google.com',
    path: '/o/oauth2/v2/auth',
    icon: 'brand-google',
  },
  'github.com': {
    origin: 'https://github.com',
    path: '/login/oauth/authorize',
    icon: 'brand-github',
  },
} as const;

export async function beginMailboxSocial(method: Method) {
  const { data, error } = await api.POST('/auth/firebase/mailbox/start', { body: { method } });
  if (error || !data.authorizeUrl) throw new Error('Provider unavailable');
  const url = new URL(data.authorizeUrl);
  const target = provider[method];
  if (url.origin !== target.origin || url.pathname !== target.path || url.username || url.password)
    throw new Error('Unexpected provider destination');
  window.location.assign(url.href);
}

type Mode = 'mailboxLink' | 'mailboxRequested' | 'mailboxCancelled';
function consumeFragment() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const method = [...methods, 'password' as const].find(
    (candidate) => candidate === params.get('method'),
  );
  const confirmation = params.get('confirmation');
  window.history.replaceState(window.history.state, '', window.location.pathname);
  return method &&
    (method !== 'password' || firebaseAuthEmulatorUrl()) &&
    confirmation &&
    /^[A-Za-z0-9_-]{43}$/.test(confirmation)
    ? { method, confirmation }
    : null;
}

export function MailboxLinkAction({ mode }: { mode: Mode }) {
  const t = useTranslations('auth.mailboxLinking');
  const router = useRouter();
  useMailboxSessionResume(mode === 'mailboxRequested');
  const link = useRef<ReturnType<typeof consumeFragment> | undefined>(undefined);
  const [password, setPassword] = useState('');
  const [rejected, setRejected] = useState(false);
  const pending = useRef(false);
  const [state, setState] = useState<'checking' | 'ready' | 'invalid' | 'busy' | 'done'>(
    'checking',
  );
  useEffect(() => {
    if (mode !== 'mailboxLink') return;
    if (link.current === undefined) link.current = consumeFragment();
    queueMicrotask(() => setState(link.current ? 'ready' : 'invalid'));
  }, [mode]);

  async function confirm() {
    if (!link.current || pending.current) return;
    const { method, confirmation } = link.current;
    if (method === 'password' && !RegisterSchema.shape.password.safeParse(password).success) {
      setRejected(true);
      return;
    }
    pending.current = true;
    setState('busy');
    try {
      const { error } =
        method === 'password'
          ? await api.POST('/auth/firebase/mailbox/complete-password', {
              body: { method, confirmation, password },
            })
          : await api.POST('/auth/firebase/mailbox/complete-social', {
              body: { method, confirmation },
            });
      if (error) throw error;
      if (typeof BroadcastChannel === 'function') {
        const channel = new BroadcastChannel(AUTH_LINKING_REFRESH_CHANNEL);
        channel.postMessage('refresh');
        channel.close();
      }
      if (
        process.env.NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_RESUME === 'true' &&
        !authHint() &&
        !getAuthStore().getState().session
      ) {
        // A different browser, an expired continuation, or an existing session
        // still leaves the method linked; the ordinary sign-in remains available.
        const resumed = await api
          .POST('/auth/firebase/mailbox/resume', { body: { confirmation } })
          .catch(() => undefined);
        if (resumed?.data) {
          const data = resumed.data;
          getAuthStore().getState().setSession({
            accessToken: data.accessToken,
            accessTokenExpiresAt: data.accessTokenExpiresAt,
            userId: data.user.id,
          });
          const originalTabRestored = await notifyMailboxSessionReady();
          if (originalTabRestored) {
            window.close();
            // Mail clients can open a tab that JavaScript is not allowed to close.
            if (window.closed) return;
          }
          router.replace(authDestination(data.user));
          return;
        }
      }
      setState('done');
    } catch {
      setState('invalid');
    } finally {
      link.current = null;
      setPassword('');
      pending.current = false;
    }
  }
  return (
    <section className="mx-auto w-full max-w-[420px] space-y-4 text-center">
      <h1 className="text-3xl font-semibold">{t('title')}</h1>
      {mode === 'mailboxRequested' ? (
        <p role="status">{t('requested')}</p>
      ) : mode === 'mailboxCancelled' ? (
        <AuthErrorAlert>{t('retry')}</AuthErrorAlert>
      ) : state === 'invalid' ? (
        <AuthErrorAlert>{t('invalid')}</AuthErrorAlert>
      ) : state === 'done' ? (
        <p role="status">{t('connected')}</p>
      ) : state !== 'ready' ? (
        <p role="status">{t('working')}</p>
      ) : link.current?.method === 'password' ? (
        <form
          className="grid gap-4 text-left"
          onSubmit={(event) => {
            event.preventDefault();
            void confirm();
          }}
        >
          <FirebasePasswordField
            value={password}
            onChange={(next) => {
              setPassword(next);
              setRejected(false);
            }}
            rejected={rejected}
            label={t('newPassword')}
          />
          <button className={authSecondaryLinkClass}>{t('savePassword')}</button>
        </form>
      ) : (
        <button type="button" className={authSecondaryLinkClass} onClick={() => void confirm()}>
          {t(link.current?.method === 'google.com' ? 'google' : 'github')}
        </button>
      )}
      {state !== 'busy' && (
        <Link className={authSecondaryLinkClass} href="/login">
          {t('back')}
        </Link>
      )}
    </section>
  );
}
