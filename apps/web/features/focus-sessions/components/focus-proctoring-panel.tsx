'use client';

import { useTranslations } from 'next-intl';
import { PillButton, Surface } from '@/components/design';
import { useCompanionOffer } from '@/features/devices/hooks';
import { useBrowserInstallations } from '@/features/enforcement/blocking-api';
import type { MonitoringComponent } from '@fokuslah/shared';
import { isBrowserEnforcementEnabled } from '@/lib/env';
import { useRouter } from '@/i18n/navigation';
import { APP_ROUTES } from '@fokuslah/shared';
import { ScreenConsentDialog } from '@/features/screen-monitoring/components/consent-dialog';
import type { useScreenSetup } from '@/features/screen-monitoring/components/screen-setup';
import { ProctoringItem } from './proctoring-item';

/** The proctoring method set: session components plus the two blocking methods. */
export type ProctoringSelection = {
  browserBlocking: boolean;
  mobileAppBlocking: boolean;
  components: MonitoringComponent[];
};

/**
 * "Focus Proctoring" panel: the pre-focus checklist of proctoring methods
 * (focus-sessions §4 pre-session flow). Each method can be enabled or
 * disabled; enabled methods run their setup inline — extension connection,
 * Android companion pairing, camera calibration or the screen-share picker.
 */
export function FocusProctoringPanel({
  selection,
  onSelectionChange,
  screen,
}: {
  selection: ProctoringSelection;
  onSelectionChange: (next: ProctoringSelection) => void;
  screen: ReturnType<typeof useScreenSetup>;
}) {
  const t = useTranslations('focus.proctoring');
  const tScreen = useTranslations('screen');
  const tScreenSetup = useTranslations('screen.setup');
  const tCompanion = useTranslations('companion');
  const router = useRouter();
  const companion = useCompanionOffer();
  const installations = useBrowserInstallations();
  // Registration means the extension has signed in; presence is not exposed
  // (device.schema.ts), so "connected" here means at least one registration.
  const extensionReady = installations.isSuccess && installations.data.length > 0;

  const toggle = (component: MonitoringComponent, enabled: boolean) => {
    const next = enabled
      ? [...selection.components, component]
      : selection.components.filter((item) => item !== component);
    onSelectionChange({ ...selection, components: next });
  };

  const faceOrGaze = selection.components.includes('FACE') || selection.components.includes('GAZE');
  const hand = selection.components.includes('HAND');

  return (
    <Surface radius="tile" className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
          {t('title')}
        </h2>
        <p className="text-xs text-muted-foreground">{t('body')}</p>
      </div>

      <ul className="flex flex-col divide-y divide-black/5 rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/10">
        <ProctoringItem
          checked={selection.browserBlocking}
          onCheckedChange={(next) =>
            onSelectionChange({ ...selection, browserBlocking: next })
          }
          title={t('methods.browserBlocking')}
          description={t('methods.browserBlockingBody')}
          status={
            isBrowserEnforcementEnabled()
              ? extensionReady
                ? t('status.extensionReady')
                : t('status.extensionMissing')
              : t('status.unavailable')
          }
          statusTone={extensionReady ? 'ready' : 'warn'}
        >
          {isBrowserEnforcementEnabled() && !extensionReady ? (
            <p className="text-xs text-muted-foreground">{t('setup.extensionHint')}</p>
          ) : null}
        </ProctoringItem>

        <ProctoringItem
          checked={selection.mobileAppBlocking}
          onCheckedChange={(next) => onSelectionChange({ ...selection, mobileAppBlocking: next })}
          title={t('methods.mobileAppBlocking')}
          description={t('methods.mobileAppBlockingBody')}
          status={t('status.unavailable')}
        >
          <p className="text-xs text-muted-foreground">{t('setup.comingSoon')}</p>
        </ProctoringItem>

        <ProctoringItem
          checked={faceOrGaze}
          onCheckedChange={(next) => {
            // FACE and GAZE move together in the pre-focus checklist: both
            // need the same webcam calibration (attention-monitoring §3).
            const nextComponents = next
              ? [
                  ...selection.components.filter(
                    (component) => component !== 'FACE' && component !== 'GAZE',
                  ),
                  'FACE' as const,
                  'GAZE' as const,
                ]
              : selection.components.filter(
                  (component) => component !== 'FACE' && component !== 'GAZE',
                );
            onSelectionChange({ ...selection, components: nextComponents });
          }}
          title={t('methods.faceGaze')}
          description={t('methods.faceGazeBody')}
          status={t('status.calibrateFirst')}
        >
          <p className="text-xs text-muted-foreground">{t('setup.calibrationHint')}</p>
          <PillButton
            size="sm"
            variant="outline"
            className="mt-2 w-fit"
            onClick={() => router.push(APP_ROUTES.FOCUS_CALIBRATE)}
          >
            {t('setup.calibrate')}
          </PillButton>
        </ProctoringItem>

        <ProctoringItem
          checked={hand}
          onCheckedChange={(next) => toggle('HAND', next)}
          title={t('methods.hand')}
          description={t('methods.handBody')}
          status={
            companion.state.kind === 'connected'
              ? tCompanion('connected')
              : companion.state.kind === 'waiting' || companion.state.kind === 'accepted'
                ? tCompanion('waitingStatus')
                : t('status.pairFirst')
          }
          statusTone={companion.state.kind === 'connected' ? 'ready' : 'muted'}
        >
          <PhoneCompanionSetup />
        </ProctoringItem>

        <ProctoringItem
          checked={screen.selected}
          ariaLabel={tScreenSetup('select')}
          onCheckedChange={(next) => {
            // screen.select() owns the whole flow: consent dialog when enabling,
            // teardown (stop + release) when disabling. The checked state follows
            // screen.selected so a cancelled consent leaves the box unchecked.
            screen.select();
            toggle('SCREEN', next);
          }}
          title={t('methods.screen')}
          description={t('methods.screenBody')}
          status={
            screen.selected && screen.control.share
              ? t('status.screenReady')
              : screen.selected
                ? t('status.screenPending')
                : undefined
          }
          statusTone={screen.selected && screen.control.share ? 'ready' : 'muted'}
        >
          {screen.selected ? (
            <div className="grid justify-items-start gap-2">
              {!screen.browserOnly && screen.control.binding.readiness !== 'READY' ? (
                <>
                  <p role="status">{tScreen('binding.' + screen.control.binding.readiness)}</p>
                  {screen.control.binding.readiness === 'MISSING' &&
                    !screen.control.binding.bindingId && (
                      <>
                        <p>{tScreen('fallbackDisclosure')}</p>
                        {screen.control.binding.probing && (
                          <p role="status">{tScreen('fallbackProbing')}</p>
                        )}
                        <PillButton
                          size="sm"
                          disabled={screen.pending || screen.control.binding.probing}
                          onClick={() => void screen.acceptFallback()}
                        >
                          {tScreen('fallbackAccept')}
                        </PillButton>
                      </>
                    )}
                  <PillButton size="sm" variant="outline" onClick={screen.control.retry}>
                    {tScreen('retry')}
                  </PillButton>
                </>
              ) : screen.control.share ? (
                <p role="status">
                  {tScreen(screen.control.share.surface === 'monitor' ? 'shared' : 'limited')}
                </p>
              ) : (
                <PillButton
                  size="sm"
                  disabled={screen.control.picking}
                  onClick={() => void screen.control.pick()}
                >
                  {tScreen('share')}
                </PillButton>
              )}
              {screen.control.failure ? <p role="alert">{tScreen('pickerError')}</p> : null}
              {screen.control.notShared ? (
                <p role="status">{tScreen('notShared')}</p>
              ) : null}
              {screen.error && !screen.dialog ? (
                <p role="alert">{tScreen('fallbackRetry')}</p>
              ) : null}
            </div>
          ) : null}
        </ProctoringItem>
      </ul>

      {screen.dialog ? (
        <ScreenConsentDialog
          pending={screen.pending}
          failed={screen.error}
          direct={!screen.bindingMode}
          onDismiss={screen.dismiss}
          onAccept={() => void screen.accept()}
        />
      ) : null}
    </Surface>
  );
}

/** The phone-camera pairing flow, inlined into the hand-tracking row. */
function PhoneCompanionSetup() {
  const t = useTranslations('companion');
  const tError = useTranslations('errors');
  const { state, offer, cancel, busy, errorCode, secondsLeft } = useCompanionOffer();
  const canWithdraw = state.kind === 'waiting' || state.kind === 'accepted' || state.kind === 'expired';

  return (
    <div className="grid content-start gap-2">
      <p aria-live="polite" className="text-xs text-muted-foreground">
        {state.kind === 'idle' && t('intro')}
        {state.kind === 'waiting' && t('waitingStatus')}
        {state.kind === 'accepted' && t('accepted')}
        {state.kind === 'connected' && t('connected')}
        {state.kind === 'disconnected' && t('disconnected')}
        {state.kind === 'expired' && t('expired')}
      </p>
      {state.kind === 'waiting' ? (
        <p className="text-xs tabular-nums">{t('waiting', { seconds: secondsLeft })}</p>
      ) : null}
      {errorCode ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {tError.has(errorCode) ? tError(errorCode) : tError('GENERIC')}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {state.kind === 'idle' || state.kind === 'expired' || state.kind === 'disconnected' ? (
          <PillButton type="button" size="sm" variant="outline" disabled={busy} onClick={() => void offer()}>
            {t('use')}
          </PillButton>
        ) : null}
        {state.kind === 'waiting' || state.kind === 'accepted' ? (
          <PillButton type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void cancel()}>
            {t('cancel')}
          </PillButton>
        ) : null}
        {canWithdraw ? (
          <PillButton type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void cancel()}>
            {t('continueWithout')}
          </PillButton>
        ) : null}
      </div>
    </div>
  );
}
