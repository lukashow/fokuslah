'use client';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api-client';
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
  const control = useShareControl(null, connection, selected);
  const generation = useRef(0);
  useEffect(() => {
    setConsentedOwner(null);
    setDialog(false);
    const off = listenScreenStop(() => {
      ++generation.current;
      setConsentedOwner(null);
      setDialog(false);
    });
    return () => {
      ++generation.current;
      off();
    };
  }, [control.owner]);
  const select = () => {
    if (selected) {
      setConsentedOwner(null);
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
    } catch {
      if (g === generation.current) setError(true);
    } finally {
      setPending(false);
    }
  };
  return {
    selected,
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
          {control.binding.readiness !== 'READY' ? (
            <>
              <p role="status">{t('binding.' + control.binding.readiness)}</p>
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
