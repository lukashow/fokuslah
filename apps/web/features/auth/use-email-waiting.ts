'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AuthResult } from '@fokuslah/schemas';
import type { Locale } from '@fokuslah/shared';
import { firebaseBrowserEnabled } from '@/lib/firebase-auth-boundary';
import {
  clearPendingVerification,
  readExpiredPendingUid,
  readPendingVerification,
  suspendPendingVerification,
  verificationChannel,
  VERIFICATION_INTERVAL,
  type PendingVerification,
} from './pending-email-verification';
import { completeEmailVerification, discardPendingEmail } from './complete-email-verification';
import { authErrorCode } from './hooks';

export function useEmailWaiting(
  enabled: boolean,
  locale: Locale,
  onSuccess: (data: AuthResult) => void,
) {
  const sdkEnabled = firebaseBrowserEnabled();
  const [waiting, setWaiting] = useState<PendingVerification>();
  const [waitingError, setWaitingError] = useState<
    'verificationExpired' | 'verificationRetry' | 'signupRequired'
  >();
  const controller = useRef<AbortController>(undefined);
  const retry = useRef<() => void>(undefined);

  useEffect(() => {
    if (!sdkEnabled) {
      clearPendingVerification();
      return;
    }
    const expiredUid = readExpiredPendingUid();
    if (expiredUid) void discardPendingEmail(expiredUid).catch(() => undefined);
    const pending = readPendingVerification();
    if (!enabled && pending) {
      clearPendingVerification();
      void discardPendingEmail(pending.uid).catch(() => undefined);
    }
    if (enabled) queueMicrotask(() => setWaiting(pending));
  }, [enabled, sdkEnabled]);

  const cancel = useCallback(() => {
    controller.current?.abort();
    clearPendingVerification();
    setWaiting(undefined);
    if (sdkEnabled && waiting) void discardPendingEmail(waiting.uid).catch(() => undefined);
  }, [sdkEnabled, waiting]);

  useEffect(() => {
    if (!sdkEnabled || !waiting || !enabled) return;
    const abort = new AbortController();
    controller.current = abort;
    const channel = verificationChannel();
    const expire = () => {
      setWaitingError('verificationExpired');
      cancel();
    };
    const check = () => {
      if (abort.signal.aborted) return;
      if (Date.now() >= waiting.expiresAt) return expire();
      setWaitingError(undefined);
      void completeEmailVerification(locale, abort.signal)
        .then((result) => {
          if (abort.signal.aborted) return;
          if (!result) {
            if (!readPendingVerification()) setWaiting(undefined);
            return;
          }
          setWaiting(undefined);
          onSuccess(result);
        })
        .catch((error: unknown) => {
          if (abort.signal.aborted) return;
          if (authErrorCode(error, 'GENERIC') === 'AUTH_FIREBASE_SIGNUP_REQUIRED') {
            setWaitingError('signupRequired');
            cancel();
          } else setWaitingError('verificationRetry');
        });
    };
    const visible = () => {
      if (!document.hidden) check();
    };
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.data === 'verified') check();
    };
    const onLink = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest('a');
      if (!link || link.target === '_blank' || event.metaKey || event.ctrlKey || event.shiftKey)
        return;
      const dest = new URL(link.href);
      if (
        /^\/(en|ms|zh-CN)\/auth\/action\/?$/.test(dest.pathname) &&
        dest.origin === location.origin
      )
        return;
      cancel();
    };
    const originalPath = location.pathname;
    const onTraversal = () => {
      if (
        location.pathname !== originalPath &&
        !/^\/(en|ms|zh-CN)\/auth\/action\/?$/.test(location.pathname) &&
        readPendingVerification()
      )
        cancel();
    };
    const onPageHide = () => {
      abort.abort();
      suspendPendingVerification();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) cancel();
    };
    retry.current = check;
    check();
    const timeout = window.setTimeout(expire, Math.max(0, waiting.expiresAt - Date.now()));
    const interval = window.setInterval(visible, VERIFICATION_INTERVAL);
    window.addEventListener('focus', check);
    window.addEventListener('popstate', onTraversal);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', visible);
    document.addEventListener('click', onLink, true);
    channel?.addEventListener('message', onMessage);
    return () => {
      abort.abort();
      retry.current = undefined;
      window.clearTimeout(timeout);
      window.clearInterval(interval);
      window.removeEventListener('focus', check);
      window.removeEventListener('popstate', onTraversal);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', visible);
      document.removeEventListener('click', onLink, true);
      channel?.close();
      queueMicrotask(onTraversal);
    };
  }, [cancel, enabled, locale, onSuccess, sdkEnabled, waiting]);

  return { waiting, setWaiting, waitingError, cancel, retry };
}
