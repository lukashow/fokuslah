'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  const scope = {
    owner,
    connection: connection ?? '',
    ...(session ? { sessionId: session } : {}),
    ...(token ? { shareToken: token } : {}),
  };
  const { source, binding } = useBinding(scope, consent === true);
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
    const off = listenScreenStop(() => {
      revoked.current = true;
      setStoppedByConsent(true);
      stop();
    });
    return () => {
      off();
      stop();
    };
  }, [stop, connection]);
  useEffect(() => {
    // Setup accepts a new grant only after a server-acknowledged disclosure.
    if (session === null && consent === true) {
      revoked.current = false;
      setStoppedByConsent(false);
    }
  }, [session, consent]);
  useEffect(() => {
    if (consent === false || (consent === true && !source.read(scope).fallbackLease)) stop();
  }, [consent, binding.fallbackLease, stop]);
  const ready = () =>
    Boolean(
      owner &&
      connection &&
      !revoked.current &&
      getAuthStore().getState().session?.userId === owner &&
      valid.current === true &&
      !!source.read(scope).fallbackLease,
    );
  const pick = async () => {
    if (pending.current || !ready()) return;
    const ticket = ++nonce.current,
      before = source.read(scope);
    const allowed = () =>
      ticket === nonce.current &&
      ready() &&
      source.read(scope).fallbackLease === before.fallbackLease;
    pending.current = true;
    setPicking(true);
    setOutcome('idle');
    let acquired: ScreenShare | undefined;
    try {
      acquired = await openScreenShare({
        allowed,
        onEnded: () => {
          if (acquired) lease.endShare(acquired);
        },
      });
      if (!allowed() || !acquired.isLive()) {
        acquired.stop();
        return;
      }
      lease.attach(owner, session, acquired);
    } catch (error) {
      if (allowed()) setOutcome(error instanceof ScreenNotShared ? 'notShared' : 'failure');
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
