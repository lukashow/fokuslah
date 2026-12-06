'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthStore } from '@/providers/auth-provider';
import { getAuthStore } from '@/stores/auth';
import { openScreenShare, type ScreenShare } from './capture';
import { useBinding, useScreenLease } from './focus-screen-provider';
import { ScreenNotShared } from './capture/display-share';
import { listenScreenStop } from './screen-consent';

/** Picker is called from a button gesture only. Re-check after the user returns from the picker.
 * CR-0024: browser-only is the only mode — the binding status is the fallback lease. */
export function useShareControl(
  session: string | null,
  connection: string | undefined,
  consent: boolean | undefined,
) {
  const owner = useAuthStore((s) => s.session?.userId) ?? '';
  const { lease, share } = useScreenLease(owner, session);
  const token = lease.shareToken(owner, session, share);
  const scope = useMemo(
    () => ({
      owner,
      connection: connection ?? '',
      ...(session ? { sessionId: session } : {}),
      ...(token ? { shareToken: token } : {}),
    }),
    [owner, connection, session, token],
  );
  const { source, binding } = useBinding(scope, Boolean(owner && connection));
  const nonce = useRef(0),
    pending = useRef(false);
  const valid = useRef(consent);
  valid.current = consent;
  const revoked = useRef(false);
  const [stoppedByConsent, setStoppedByConsent] = useState(false);
  const [outcome, setOutcome] = useState<'idle' | 'notShared' | 'failure'>('idle'),
    [picking, setPicking] = useState(false);
  const stop = useCallback(() => {
    ++nonce.current;
    lease.drop(owner, session);
  }, [lease, owner, session]);
  useEffect(() => {
    lease.cancelDrop(owner, session);
    const off = listenScreenStop(() => {
      revoked.current = true;
      setStoppedByConsent(true);
      stop();
    });
    return () => {
      off();
      ++nonce.current;
      lease.scheduleDrop(owner, session);
    };
  }, [lease, owner, session, stop]);
  useEffect(() => {
    // Setup accepts a new grant only after a server-acknowledged disclosure.
    if (session === null && consent === true) {
      revoked.current = false;
      setStoppedByConsent(false);
    }
  }, [session, consent]);
  useEffect(() => {
    if (session && consent === false) {
      stop();
      return;
    }
    if (!session || !connection || consent !== true || !share || source.read(scope).fallbackLease)
      return;
    // Keep the transferred track while the server acknowledges the active scope.
    // A transient denial (socket reconnect, setup→session handoff, preparation
    // pause) must never stop a share the user already granted; retry instead.
    let current = true;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const request = () => {
      if (
        !current ||
        valid.current !== true ||
        lease.for(owner, session) !== share ||
        !share.isLive()
      )
        return;
      void source.requestFallback?.(scope).then((ok) => {
        if (!current || ok === true || source.read(scope).fallbackLease) return;
        attempt += 1;
        timer = setTimeout(request, Math.min(10_000, 500 * 2 ** attempt));
      });
    };
    request();
    return () => {
      current = false;
      if (timer) clearTimeout(timer);
    };
  }, [
    consent,
    binding.fallbackLease,
    stop,
    session,
    owner,
    connection,
    scope,
    source,
    lease,
    share,
  ]);
  const ready = () =>
    Boolean(
      owner &&
      connection &&
      !revoked.current &&
      getAuthStore().getState().session?.userId === owner &&
      valid.current === true &&
      !!source.read(scope).fallbackLease,
    );
  const pick = async (authorizeSetup?: () => Promise<boolean>) => {
    if (pending.current || (!authorizeSetup && !ready())) return 'ignored';
    if (authorizeSetup) revoked.current = false;
    const ticket = ++nonce.current,
      before = source.read(scope);
    const allowed = () =>
      ticket === nonce.current &&
      !revoked.current &&
      getAuthStore().getState().session?.userId === owner &&
      (authorizeSetup || (ready() && source.read(scope).fallbackLease === before.fallbackLease));
    pending.current = true;
    setPicking(true);
    setOutcome('idle');
    let acquired: ScreenShare | undefined;
    try {
      acquired = await openScreenShare({
        allowed: () => Boolean(allowed()),
        onEnded: () => {
          if (acquired) lease.endShare(acquired);
        },
      });
      // A native track may be acquired during the gesture, but never attached
      // (and therefore never sampled) before the consent and lease are proved.
      const authorized = allowed() && (!authorizeSetup || (await authorizeSetup()));
      if (!authorized || !allowed() || !acquired.isLive() || !source.read(scope).fallbackLease) {
        acquired.stop();
        return 'failure';
      }
      lease.attach(owner, session, acquired);
      return 'shared';
    } catch (error) {
      acquired?.stop();
      if (allowed()) setOutcome(error instanceof ScreenNotShared ? 'notShared' : 'failure');
      return error instanceof ScreenNotShared ? 'notShared' : 'failure';
    } finally {
      pending.current = false;
      setPicking(false);
    }
  };
  return {
    owner,
    scope,
    source,
    binding,
    lease,
    share,
    ready,
    pick,
    picking,
    failure: outcome === 'failure',
    notShared: outcome === 'notShared',
    stoppedByConsent,
    stop,
    retry: () => source.refresh(scope),
  };
}
