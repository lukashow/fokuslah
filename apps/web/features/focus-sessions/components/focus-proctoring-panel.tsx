'use client';

import { useEffect, useRef, useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import type { MonitoringComponent } from '@fokuslah/shared';
import { APP_ROUTES } from '@fokuslah/shared';
import { Surface } from '@/components/design';
import { useCompanionOffer, useDevicesQuery } from '@/features/devices/hooks';
import { useBrowserInstallations } from '@/features/enforcement/blocking-api';
import { ScreenConsentDialog } from '@/features/screen-monitoring/components/consent-dialog';
import { useLocalWebcamCalibration } from '@/features/attention-monitoring/components/use-local-webcam-calibration';
import type { useScreenSetup } from '@/features/screen-monitoring/components/screen-setup';
import { useRouter } from '@/i18n/navigation';
import { isBrowserEnforcementEnabled } from '@/lib/env';
import { useCameraPermissionGranted } from './use-camera-permission-granted';
import { AndroidInstallDialog } from './android-install-dialog';
import { CompanionOfferDialog } from './companion-offer-dialog';
import { ExtensionInstallDialog } from './extension-install-dialog';
import { ProctoringCard } from './proctoring-card';

/** The proctoring method set: session components plus the two blocking methods. */
export type ProctoringSelection = {
  mobileAppBlocking: boolean;
  components: MonitoringComponent[];
};

/** Which setup popup (if any) is open above the checklist. */
type SetupDialog = 'extension' | 'android-install' | 'companion-hand' | null;

/**
 * "Focus Proctoring" panel: the pre-focus checklist of proctoring methods
 * (focus-sessions §4 pre-session flow). Methods are laid out as cards — two
 * per group — so each method shows its name, icon and live readiness at a
 * glance. Activating a ready card toggles it for the session; an unready card
 * runs its setup flow instead (screen picker, camera prompt, install or
 * pairing popup).
 */
export function FocusProctoringPanel({
  selection,
  cameraConsented,
  onFaceReadyChange,
  onSelectionChange,
  screen,
}: {
  selection: ProctoringSelection;
  cameraConsented: boolean;
  onFaceReadyChange: (ready: boolean) => void;
  onSelectionChange: (next: ProctoringSelection) => void;
  screen: ReturnType<typeof useScreenSetup>;
}) {
  const t = useTranslations('focus.proctoring');
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const companion = useCompanionOffer();
  const devices = useDevicesQuery();
  const installations = useBrowserInstallations();
  // A registered extension has signed in and will block distracting sites.
  const browserEnabled = isBrowserEnforcementEnabled();
  const extensionReady =
    browserEnabled && installations.isSuccess && installations.data.length > 0;
  // Mobile app blocking only requires an active registered Android device;
  // it is independent from the camera Hand-Detection Companion Offer handshake.
  const androidAppReady =
    devices.isSuccess &&
    devices.data.some((device) => device.type === 'ANDROID' && device.revokedAt === null);
  const androidAppOnline =
    androidAppReady &&
    devices.data.some(
      (device) => device.type === 'ANDROID' && device.revokedAt === null && device.online,
    );
  const companionConnected = companion.state.kind === 'connected';

  const [dialog, setDialog] = useState<SetupDialog>(null);
  const [cameraError, setCameraError] = useState(false);
  // The widest card sets the square edge for every card, so the grid stays even.
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [cardSize, setCardSize] = useState<number | undefined>(undefined);

  const toggle = (component: MonitoringComponent, enabled: boolean) => {
    const next = enabled
      ? [...selection.components, component]
      : selection.components.filter((item) => item !== component);
    onSelectionChange({ ...selection, components: next });
  };

  const faceOrGaze = selection.components.includes('FACE') || selection.components.includes('GAZE');
  const hand = selection.components.includes('HAND');
  // Web-only M3-03 slice: a locally saved calibration means the method is
  // ready to use; the server profile check lands with the profile API.
  const { calibrated: webcamCalibrated, calibratedAt } = useLocalWebcamCalibration();

  const cameraPermissionGranted = useCameraPermissionGranted();
  const faceReady = cameraConsented && webcamCalibrated && cameraPermissionGranted;
  useEffect(() => {
    onFaceReadyChange(faceReady);
  }, [faceReady, onFaceReadyChange]);

  const screenReady = screen.selected && Boolean(screen.control.share);
  const selectedCount = [
    screen.selected,
    faceOrGaze,
    androidAppOnline && selection.mobileAppBlocking,
    hand,
    extensionReady,
  ].filter(Boolean).length;

  const activateScreen = () => {
    if (screen.selected && !screen.control.share) {
      void screen.control.pick();
      return;
    }
    screen.select();
  };

  const activateFace = async () => {
    if (!webcamCalibrated) {
      setCameraError(false);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        stream.getTracks().forEach((track) => track.stop());
        router.push(APP_ROUTES.FOCUS_CALIBRATE);
      } catch {
        setCameraError(true);
      }
      return;
    }
    const nextComponents = faceOrGaze
      ? selection.components.filter((component) => component !== 'FACE' && component !== 'GAZE')
      : [
          ...selection.components.filter(
            (component) => component !== 'FACE' && component !== 'GAZE',
          ),
          'FACE' as const,
        ];
    onSelectionChange({ ...selection, components: nextComponents });
  };

  const activateMobile = () => {
    if (!androidAppOnline) {
      setDialog('android-install');
      return;
    }
    onSelectionChange({ ...selection, mobileAppBlocking: !selection.mobileAppBlocking });
  };

  const activateHand = () => {
    if (!companionConnected) {
      setDialog('companion-hand');
      return;
    }
    toggle('HAND', !hand);
  };

  const faceStatus = !webcamCalibrated
    ? t('status.notCalibrated')
    : !faceReady
      ? t('status.faceSetupNeeded')
      : calibratedAt
        ? t('status.calibratedAt', {
            date: format.dateTime(new Date(calibratedAt), { dateStyle: 'medium' }),
          })
        : t('status.calibrated');

  const companionDialogDone = () => {
    toggle('HAND', true);
    setDialog(null);
  };

  // Re-measure whenever a label can change; cards render at their natural width
  // for one frame, then snap to the widest one.
  const labelsSignature = [
    locale,
    screenReady,
    faceStatus,
    extensionReady,
    androidAppOnline,
    companionConnected,
  ].join('|');
  useEffect(() => {
    setCardSize(undefined);
    const frame = requestAnimationFrame(() => {
      const widths = Object.values(cardRefs.current)
        .filter((element): element is HTMLButtonElement => element !== null)
        .map((element) => element.getBoundingClientRect().width);
      if (widths.length) setCardSize(Math.ceil(Math.max(...widths)));
    });
    return () => cancelAnimationFrame(frame);
  }, [labelsSignature]);

  return (
    <Surface radius="tile" className="flex w-fit max-w-full flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
            {t('title')}
          </h2>
          <p className="max-w-xs text-xs text-muted-foreground">{t('body')}</p>
        </div>
        <span
          data-testid="proctoring-selected-count"
          data-selected={selectedCount}
          className="shrink-0 rounded-full bg-ink px-2.5 py-1 text-xs font-medium text-white dark:bg-white dark:text-ink"
        >
          {t('selectedCount', { selected: selectedCount, total: 5 })}
        </span>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-ink dark:text-white">
          {t('sections.monitoring')}
        </h3>
        <ul className="flex flex-wrap gap-3">
          <ProctoringCard
            size={cardSize}
            buttonRef={(element) => {
              cardRefs.current.screen = element;
            }}
            icon="screen-share"
            title={t('methods.screen')}
            status={screenReady ? t('status.screenShared') : t('status.screenNotShared')}
            ready={screenReady}
            selected={screen.selected}
            onActivate={activateScreen}
          />
          <ProctoringCard
            size={cardSize}
            buttonRef={(element) => {
              cardRefs.current.face = element;
            }}
            icon="face-id"
            title={t('methods.faceGaze')}
            status={faceStatus}
            ready={faceReady}
            selected={faceOrGaze}
            onActivate={() => void activateFace()}
            action={{
              label: t('actions.recalibrate'),
              onClick: () => router.push(APP_ROUTES.FOCUS_CALIBRATE),
            }}
          />
        </ul>
        {cameraError ? (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {t('setup.cameraError')}
          </p>
        ) : null}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-ink dark:text-white">
          {t('sections.extension')}
        </h3>
        <ul className="flex flex-wrap gap-3">
          <ProctoringCard
            size={cardSize}
            buttonRef={(element) => {
              cardRefs.current.browser = element;
            }}
            icon="puzzle"
            title={t('methods.browserBlocking')}
            status={
              !browserEnabled
                ? t('status.extensionPolicyDisabled')
                : extensionReady
                  ? t('status.extensionConnected')
                  : t('status.extensionNotReady')
            }
            ready={extensionReady}
            selected={extensionReady}
            toggle={false}
            onActivate={() => setDialog('extension')}
            action={{
              label: t('actions.refresh'),
              onClick: () => void installations.refetch?.(),
            }}
          />
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-ink dark:text-white">{t('sections.phone')}</h3>
        <ul className="flex flex-wrap gap-3">
          <ProctoringCard
            size={cardSize}
            buttonRef={(element) => {
              cardRefs.current.mobile = element;
            }}
            icon="device-mobile"
            title={t('methods.mobileAppBlocking')}
            status={androidAppOnline ? t('status.appConnected') : t('status.appNotConnected')}
            ready={androidAppOnline}
            selected={androidAppOnline && selection.mobileAppBlocking}
            onActivate={activateMobile}
            action={{
              label: t('actions.refresh'),
              onClick: () => void devices.refetch?.(),
            }}
          />
          <ProctoringCard
            size={cardSize}
            buttonRef={(element) => {
              cardRefs.current.hand = element;
            }}
            icon="hand-stop"
            title={t('methods.hand')}
            status={companionConnected ? t('status.cameraReady') : t('status.cameraNotReady')}
            ready={companionConnected}
            selected={hand}
            onActivate={activateHand}
            action={{ label: t('actions.recalibrate'), onClick: () => setDialog('companion-hand') }}
          />
        </ul>
      </section>

      {screen.dialog ? (
        <ScreenConsentDialog
          pending={screen.pending}
          failed={screen.error}
          direct
          onDismiss={screen.dismiss}
          onAccept={() => void screen.accept()}
        />
      ) : null}
      {dialog === 'extension' ? <ExtensionInstallDialog onDismiss={() => setDialog(null)} /> : null}
      {dialog === 'android-install' ? (
        <AndroidInstallDialog onDismiss={() => setDialog(null)} />
      ) : null}
      {dialog === 'companion-hand' ? (
        <CompanionOfferDialog
          companion={companion}
          onDone={companionDialogDone}
          onDismiss={() => setDialog(null)}
        />
      ) : null}
    </Surface>
  );
}
