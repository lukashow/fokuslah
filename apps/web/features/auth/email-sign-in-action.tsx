'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api-client';
import { Link, useRouter } from '@/i18n/navigation';
import { getAuthStore } from '@/stores/auth';
import { authDestination, authHint } from './complete-email-verification';
import { notifyMailboxSessionReady } from './use-mailbox-session-resume';
import { authSecondaryLinkClass } from './auth-action-styles';
import { AuthErrorAlert } from './auth-error-alert';

export function EmailSignInAction() {
  const t = useTranslations('auth.firebase');
  const tEmail = useTranslations('auth.emailSignIn');
  const router = useRouter();
  const code = useRef<string | null | undefined>(undefined);
  const busy = useRef(false);
  const [state, setState] = useState<'checking' | 'ready' | 'working' | 'invalid'>('checking');
  useEffect(() => {
    if (code.current === undefined) {
      const { hash, pathname } = window.location;
      const raw = new URLSearchParams(hash.slice(1)).get('confirmation');
      code.current = raw && /^[A-Za-z0-9_-]{43}$/.test(raw) ? raw : null;
      window.history.replaceState(window.history.state, '', pathname);
    }
    queueMicrotask(() => setState(code.current ? 'ready' : 'invalid'));
  }, []);

  async function finish() {
    const confirmation = code.current;
    if (!confirmation || busy.current) return;
    if (authHint() || getAuthStore().getState().session) {
      setState('invalid');
      return;
    }
    busy.current = true;
    setState('working');
    try {
      const { data, error } = await api.POST('/auth/firebase/email/complete', {
        body: { confirmation },
      });
      if (error || !data) throw new Error('Email sign-in failed');
      getAuthStore().getState().setSession({
        accessToken: data.accessToken,
        accessTokenExpiresAt: data.accessTokenExpiresAt,
        userId: data.user.id,
      });
      if (await notifyMailboxSessionReady()) {
        window.close();
        if (window.closed) return;
      }
      router.replace(authDestination(data.user));
    } catch {
      setState('invalid');
    } finally {
      code.current = null;
      busy.current = false;
    }
  }

  return (
    <section className="mx-auto grid w-full max-w-[420px] gap-4 text-center">
      <h1 className="text-3xl font-semibold">{tEmail('confirm')}</h1>
      {state === 'ready' ? (
        <button type="button" className={authSecondaryLinkClass} onClick={() => void finish()}>
          {tEmail('confirm')}
        </button>
      ) : state === 'invalid' ? (
        <>
          <AuthErrorAlert>{tEmail('invalid')}</AuthErrorAlert>
          <Link href="/login" className={authSecondaryLinkClass}>
            {t('signIn')}
          </Link>
        </>
      ) : (
        <p role="status">{t('signingIn')}</p>
      )}
    </section>
  );
}
