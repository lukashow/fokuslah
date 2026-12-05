'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { COMPANION_OFFER_TTL_SECONDS } from '@fokuslah/shared';
import { Badge, PillButton } from '@/components/design';
import type { useCompanionOffer } from '@/features/devices/hooks';

/**
 * The "connect your phone" popup behind the mobile-app and hand-tracking
 * cards. It opens a Companion Offer (the phone has COMPANION_OFFER_TTL_SECONDS
 * to accept) and shows the live countdown until a phone answers.
 */
export function CompanionOfferDialog({
  companion,
  onDone,
  onDismiss,
}: {
  companion: ReturnType<typeof useCompanionOffer>;
  onDone: () => void;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const started = useRef(false);
  const t = useTranslations('focus.proctoring.companionDialog');
  const tCompanion = useTranslations('companion');
  const tError = useTranslations('errors');
  const { state, offer, cancel, busy, errorCode, secondsLeft } = companion;

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // Opening the popup starts the 120-second handshake straight away.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (state.kind === 'idle') void offer();
  }, [offer, state.kind]);

  const close = () => {
    if (state.kind === 'waiting' || state.kind === 'accepted') void cancel();
    onDismiss();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="companion-offer-heading"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      className="dialog-anim m-auto w-[min(92vw,26rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <Badge variant="ink">{t('eyebrow')}</Badge>
      <h2 id="companion-offer-heading" className="mt-4 text-2xl font-semibold">
        {t('title')}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{tCompanion('intro')}</p>

      <div
        aria-live="polite"
        className="my-5 rounded-tile bg-black/[0.03] p-4 text-center dark:bg-white/5"
      >
        {state.kind === 'waiting' ? (
          <>
            <p className="text-sm font-medium">{tCompanion('waitingStatus')}</p>
            <p className="mt-1 text-4xl font-semibold tabular-nums">{secondsLeft}</p>
            <p className="text-xs text-muted-foreground">
              {t('secondsLeft', { total: COMPANION_OFFER_TTL_SECONDS })}
            </p>
          </>
        ) : null}
        {state.kind === 'accepted' ? <p className="text-sm">{tCompanion('accepted')}</p> : null}
        {state.kind === 'connected' ? (
          <p className="text-sm font-medium">{tCompanion('connected')}</p>
        ) : null}
        {state.kind === 'disconnected' ? (
          <p className="text-sm">{tCompanion('disconnected')}</p>
        ) : null}
        {state.kind === 'expired' ? <p className="text-sm">{tCompanion('expired')}</p> : null}
        {state.kind === 'idle' ? <p className="text-sm">{tCompanion('instructions')}</p> : null}
      </div>

      {state.kind === 'waiting' ? (
        <p className="mb-4 text-xs text-muted-foreground">{tCompanion('instructions')}</p>
      ) : null}
      {errorCode ? (
        <p role="alert" className="mb-4 text-xs text-red-600 dark:text-red-400">
          {tError.has(errorCode) ? tError(errorCode) : tError('GENERIC')}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {state.kind === 'connected' ? <PillButton onClick={onDone}>{t('done')}</PillButton> : null}
        {state.kind === 'idle' || state.kind === 'expired' || state.kind === 'disconnected' ? (
          <PillButton disabled={busy} onClick={() => void offer()}>
            {state.kind === 'idle' ? tCompanion('use') : tCompanion('askAgain')}
          </PillButton>
        ) : null}
        <PillButton variant="outline" disabled={busy} onClick={close}>
          {state.kind === 'waiting' || state.kind === 'accepted'
            ? tCompanion('cancel')
            : t('close')}
        </PillButton>
      </div>
    </dialog>
  );
}
