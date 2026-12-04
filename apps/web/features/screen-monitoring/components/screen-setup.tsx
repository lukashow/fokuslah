'use client';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { userKeys } from '@/features/users/hooks';
import { getAuthStore } from '@/stores/auth';
import { useAuthStore } from '@/providers/auth-provider';
import { useShareControl } from '../use-share-control';
import { listenScreenStop } from '../screen-consent';

/** CR-0024: the direct browser-only flow is the only flow. One gesture records
 * the per-session consent, acquires the browser-only lease and opens the picker. */
export function useScreenSetup(connection: string | undefined) {
  const ownerId = useAuthStore((s) => s.session?.userId);
  const [consentedOwner, setConsentedOwner] = useState<string | null>(null),
    [dialog, setDialog] = useState(false);
  const selected = !!ownerId && ownerId === consentedOwner;
  const [pending, setPending] = useState(false),
    [error, setError] = useState(false);
  const q = useQueryClient();
  const browserOnly = selected;
  const control = useShareControl(null, connection, selected);
  const generation = useRef(0);
  useEffect(() => {
    setConsentedOwner(null);
    setPending(false);
    setDialog(false);
    const off = listenScreenStop(() => {
      ++generation.current;
      setConsentedOwner(null);
      setPending(false);
      setDialog(false);
    });
    return () => {
      ++generation.current;
      off();
    };
  }, [control.owner]);
  const select = () => {
    if (selected) {
      setPending(false);
      setConsentedOwner(null);
      ++generation.current;
      control.stop();
      control.source.release?.(control.scope);
    } else {
      setError(false);
      setDialog(true);
    }
  };
  const accept = async () => {
    const g = generation.current,
      owner = control.owner;
    if (pending || !owner) return;
    setPending(true);
    setError(false);
    const current = () =>
      g === generation.current && getAuthStore().getState().session?.userId === owner;
    try {
      const outcome = await control.pick(async () => {
        if (!current()) return false;
        const r = await api.POST('/users/me/consents', { body: { type: 'SCREEN_MONITORING' } });
        if (r.error || !current()) return false;
        void q.invalidateQueries({ queryKey: userKeys.preferences });
        control.source.refresh(control.scope);
        return Boolean((await control.source.requestFallback?.(control.scope)) && current());
      });
      if (!current()) return;
      setConsentedOwner(outcome === 'shared' ? owner : null);
      setDialog(false);
      if (outcome === 'failure') {
        control.source.release?.(control.scope);
        setError(true);
      }
    } catch {
      if (g === generation.current) setError(true);
    } finally {
      if (g === generation.current) setPending(false);
    }
  };
  return {
    selected,
    browserOnly,
    dialog,
    pending,
    error,
    select,
    accept,
    dismiss: () => setDialog(false),
    control,
  };
}
