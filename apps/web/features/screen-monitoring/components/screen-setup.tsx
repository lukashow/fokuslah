'use client';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api-client';
import { isScreenBindingEnabled } from '@/lib/env';
import { userKeys } from '@/features/users/hooks';
import { getAuthStore } from '@/stores/auth';
import { useAuthStore } from '@/providers/auth-provider';
import { Badge, PillButton, Surface } from '@/components/design';
import { ScreenConsentDialog } from './consent-dialog';
import { useShareControl } from '../use-share-control';
import { listenScreenStop } from '../screen-consent';

export function useScreenSetup(connection: string | undefined) {
  const ownerId = useAuthStore((s) => s.session?.userId);
  const [consentedOwner, setConsentedOwner] = useState<string | null>(null),
    [dialog, setDialog] = useState(false);
  const selected = !!ownerId && ownerId === consentedOwner;
  const [pending, setPending] = useState(false),
    [error, setError] = useState(false);
  const q = useQueryClient();
  const [fallbackOwner, setFallbackOwner] = useState<string | null>(null);
  // CR-0023: flag off = direct browser-only flow; flag on = the original
  // two-path flow with the extension binding and explicit fallback consent.
  const bindingMode = isScreenBindingEnabled();
  const browserOnly = selected && (bindingMode ? fallbackOwner === ownerId : true);
  const control = useShareControl(null, connection, selected, browserOnly);
  const generation = useRef(0);
  useEffect(() => {
    setConsentedOwner(null);
    setFallbackOwner(null);
    setPending(false);
    setDialog(false);
    const off = listenScreenStop(() => {
      ++generation.current;
      setConsentedOwner(null);
      setPending(false);
      setFallbackOwner(null);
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
      setFallbackOwner(null);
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
    try {
      const r = await api.POST('/users/me/consents', { body: { type: 'SCREEN_MONITORING' } });
      if (r.error) throw r.error;
      if (g !== generation.current || getAuthStore().getState().session?.userId !== owner) return;
      setConsentedOwner(owner);
      setDialog(false);
      void q.invalidateQueries({ queryKey: userKeys.preferences });
      // CR-0023 direct flow: the same gesture that records the per-session
      // consent also acquires the browser-only lease and opens the picker.
      if (!bindingMode) {
        const ok = await control.source.requestFallback?.(control.scope);
        if (g !== generation.current || getAuthStore().getState().session?.userId !== owner)
          return;
        if (!ok) {
          setError(true);
          return;
        }
        control.pick();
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
    bindingMode,
    acceptFallback: async () => {
      if (!selected || pending) return;
      const g = generation.current;
      setPending(true);
      setError(false);
      try {
        const ok = await control.source.requestFallback?.(control.scope);
        if (g !== generation.current || getAuthStore().getState().session?.userId !== ownerId)
          return;
        if (ok) setFallbackOwner(ownerId ?? null);
        else setError(true);
      } finally {
        if (g === generation.current) setPending(false);
      }
    },
    dialog,
    pending,
    error,
    select,
    accept,
    dismiss: () => setDialog(false),
    control,
  };
}
export function ScreenSetup({ setup }: { setup: ReturnType<typeof useScreenSetup> }) {
  const t = useTranslations('screen'),
    { selected, control, dialog, pending, error } = setup;
  return (
    <Surface radius="tile" className="grid gap-3">
      <Badge className="w-fit" variant="lavender">
        {t('eyebrow')}
      </Badge>
      <label className="flex items-center gap-3 text-base font-semibold">
        <input type="checkbox" checked={selected} onChange={setup.select} />
        {t('setup.select')}
      </label>
      <p className="text-sm text-muted-foreground">{t('setup.hint')}</p>
      {selected && (
        <div className="grid justify-items-start gap-2">
          {!control.ready() ? (
            <>
              <p role="status">{t('binding.' + control.binding.readiness)}</p>
              {control.binding.readiness === 'MISSING' && !control.binding.bindingId && (
                <>
                  <p>{t('fallbackDisclosure')}</p>
                  {control.binding.probing && <p role="status">{t('fallbackProbing')}</p>}
                  <PillButton
                    size="sm"
                    disabled={pending || control.binding.probing}
                    onClick={() => void setup.acceptFallback()}
                  >
                    {t('fallbackAccept')}
                  </PillButton>
                </>
              )}
              <PillButton size="sm" variant="outline" onClick={control.retry}>
                {t('retry')}
              </PillButton>
            </>
          ) : control.share ? (
            <p role="status">{t(control.share.surface === 'monitor' ? 'shared' : 'limited')}</p>
          ) : (
            <PillButton size="sm" disabled={control.picking} onClick={() => void control.pick()}>
              {t('share')}
            </PillButton>
          )}
          {error && !dialog && <p role="alert">{t('fallbackRetry')}</p>}
          {control.notShared && <p role="status">{t('notShared')}</p>}
          {control.failure && <p role="alert">{t('pickerError')}</p>}
        </div>
      )}
      {dialog && (
        <ScreenConsentDialog
          pending={pending}
          failed={error}
          onDismiss={setup.dismiss}
          onAccept={() => void setup.accept()}
        />
      )}
    </Surface>
  );
}
