'use client';

import { useTranslations } from 'next-intl';
import { PillButton } from '@/components/design/pill-button';
import { Surface } from '@/components/design/surface';
import { useCompanionOffer } from './hooks';

/**
 * "Use phone camera" with the "Waiting for your phone…" step (device-pairing §8).
 * Hand calibration and profile choice on the phone path arrive with M3-03 / M8-06.
 */
export function PhoneCompanionPanel() {
  const t = useTranslations('companion');
  const tError = useTranslations('errors');
  const { state, offer, cancel, busy, errorCode, secondsLeft } = useCompanionOffer();
  const canWithdraw =
    state.kind === 'waiting' || state.kind === 'accepted' || state.kind === 'expired';

  return (
    <Surface variant="glass" className="mx-auto mt-6 grid max-w-2xl gap-3 p-5">
      <h2 className="text-base font-semibold">{t('title')}</h2>
      {/* Only state changes are announced; the per-second countdown stays out of the live region. */}
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {state.kind === 'idle' && t('intro')}
        {state.kind === 'waiting' && t('waitingStatus')}
        {state.kind === 'accepted' && t('accepted')}
        {state.kind === 'connected' && t('connected')}
        {state.kind === 'disconnected' && t('disconnected')}
        {state.kind === 'expired' && t('expired')}
      </p>
      {state.kind === 'waiting' ? (
        <>
          <p className="text-sm tabular-nums">{t('waiting', { seconds: secondsLeft })}</p>
          <p className="text-xs text-muted-foreground">{t('instructions')}</p>
        </>
      ) : null}
      {errorCode ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {tError.has(errorCode) ? tError(errorCode) : tError('GENERIC')}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {state.kind === 'idle' ? (
          <PillButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void offer()}
          >
            {t('use')}
          </PillButton>
        ) : null}
        {state.kind === 'expired' || state.kind === 'disconnected' ? (
          <PillButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void offer()}
          >
            {t('askAgain')}
          </PillButton>
        ) : null}
        {state.kind === 'waiting' || state.kind === 'accepted' ? (
          <PillButton type="button" variant="ghost" disabled={busy} onClick={() => void cancel()}>
            {t('cancel')}
          </PillButton>
        ) : null}
        {canWithdraw ? (
          <PillButton type="button" variant="ghost" disabled={busy} onClick={() => void cancel()}>
            {t('continueWithout')}
          </PillButton>
        ) : null}
      </div>
    </Surface>
  );
}
