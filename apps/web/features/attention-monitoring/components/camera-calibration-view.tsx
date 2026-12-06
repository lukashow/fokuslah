'use client';

/**
 * The /focus/calibrate screen: camera preview, the guided calibration
 * wizard (attention-monitoring §3 flow 2) and a live tracking preview
 * showing the derived readings against the calibrated bounds. All local:
 * the camera consent gesture posts CAMERA_MONITORING; frames never leave
 * the device (PRV-01). The completed calibration is persisted locally
 * until the profile API slice of M3-03 lands.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cn } from '@fokuslah/ui/lib/utils';
import { Icon } from '@fokuslah/ui';
import { APP_ROUTES } from '@fokuslah/shared';
import { Badge, PillButton, Surface } from '@/components/design';
import { api } from '@/lib/api-client';
import { usePreferencesQuery, userKeys } from '@/features/users/hooks';
import {
  CalibrationWizard,
  GAZE_ROUNDS,
  HOLD_MS,
  type CalibrationResult,
  type WaitingKind,
} from '../vision/calibration';
import { useCalibrationCamera } from './use-calibration-camera';
import { saveLocalCalibration, loadLocalCalibration } from './local-calibration';
import { CameraConsentDialog } from './camera-consent-dialog';

type Stage = 'preview' | 'wizard' | 'tracking';

export function CameraCalibrationView() {
  const t = useTranslations('calibrate');
  const camera = useCalibrationCamera();
  const preferences = usePreferencesQuery();
  const queryClient = useQueryClient();
  const [consentOpen, setConsentOpen] = useState(false);
  const [stage, setStage] = useState<Stage>('preview');
  const [result, setResult] = useState<CalibrationResult | null>(null);
  const wizardRef = useRef<CalibrationWizard | null>(null);
  const [wizardTick, setWizardTick] = useState(0);
  const [saved, setSaved] = useState(false);
  // The video box goes fullscreen for the wizard so calibration dots span
  // the whole screen (aspect-video letterboxing is dropped while active).
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setFullscreen] = useState(false);

  // The server consent is authoritative: a stale local marker must not let a
  // user skip the disclosure (and then fail session start with 422).
  const serverConsented = Boolean(preferences.data?.monitoringConsentAt);
  useEffect(() => {
    setResult(loadLocalCalibration());
  }, []);

  const consent = useMutation({
    mutationFn: async () => {
      const { error } = await api.POST('/users/me/consents', {
        body: { type: 'CAMERA_MONITORING' },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setConsentOpen(false);
      void queryClient.invalidateQueries({ queryKey: userKeys.preferences });
      void camera.start();
    },
  });

  const requestCamera = useCallback(() => {
    if (serverConsented) {
      void camera.start();
    } else {
      setConsentOpen(true);
    }
  }, [serverConsented, camera]);

  // Track fullscreen loss (Esc / browser chrome) so the overlay state stays
  // true to what the user sees.
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageBoxRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Feed wizard readings while the wizard stage is active.
  useEffect(() => {
    if (stage !== 'wizard' || camera.state.kind !== 'running') return;
    const reading = camera.reading;
    if (reading) {
      const wizard = wizardRef.current ?? (wizardRef.current = new CalibrationWizard());
      const out = wizard.push(
        { yawDeg: reading.yawDeg, pitchDeg: reading.pitchDeg, gaze: reading.gaze },
        performance.now(),
        !reading.isBlinking,
      );
      setWizardTick((n) => n + 1);
      if (out) {
        setResult(out);
        saveLocalCalibration(out);
        setStage('tracking');
        wizardRef.current = null;
        if (document.fullscreenElement) void document.exitFullscreen();
      }
    }
  }, [stage, camera.state.kind, camera.reading]);

  const startWizard = () => {
    wizardRef.current = new CalibrationWizard();
    setStage('wizard');
    // Dots must reach the screen edges: run the wizard in fullscreen. The
    // request rides the button click so browsers accept it.
    void stageBoxRef.current?.requestFullscreen?.();
  };

  // A recalibration must be abandonable: Exit returns to the previous preview
  // (or the tracking panel when an older calibration is still in use) without
  // losing it.
  const cancelWizard = () => {
    wizardRef.current = null;
    setStage(result ? 'tracking' : 'preview');
    if (document.fullscreenElement) void document.exitFullscreen();
  };

  const restart = () => {
    wizardRef.current = null;
    setResult(null);
    setStage('preview');
    setSaved(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  };

  const running = camera.state.kind === 'running';
  const current = wizardRef.current?.current() ?? null;
  const waiting = wizardRef.current?.waiting(performance.now()) ?? null;

  return (
    <div className="flex w-full max-w-3xl flex-col gap-5">
      <header>
        <Link
          href={APP_ROUTES.FOCUS}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-ink hover:underline dark:hover:text-white"
        >
          <Icon name="arrow-left" className="size-4" />
          {t('back')}
        </Link>
        <h1 className="mt-1 text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {t('title')}
        </h1>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{t('body')}</p>
      </header>

      <Surface className="flex flex-col gap-4" data-testid="calibrate-stage">
        <div
          ref={stageBoxRef}
          className={cn(
            'relative w-full overflow-hidden rounded-tile bg-black/5 dark:bg-white/5',
            isFullscreen
              ? // Native fullscreen: fill the screen, no letterboxing, so the
                // calibration dots truly span the display edges.
                'size-full rounded-none bg-black'
              : 'aspect-video',
          )}
          data-testid="calibrate-video-box"
        >
          <video
            ref={camera.videoRef}
            playsInline
            muted
            className="size-full scale-x-[-1] object-cover"
            data-testid="calibrate-video"
            style={{ visibility: running ? 'visible' : 'hidden' }}
          />
          {camera.landmarker !== 'ready' ? (
            <CameraPlaceholder
              icon={camera.landmarker === 'error' ? 'alert-triangle' : 'refresh'}
              text={camera.landmarker === 'error' ? t('modelError') : t('modelLoading')}
            />
          ) : !running ? (
            <CameraPlaceholder
              icon="camera"
              text={t(
                camera.state.kind === 'error' ? `cameraError.${camera.state.reason}` : 'cameraIdle',
              )}
              action={
                camera.state.kind === 'idle' ? (
                  <PillButton size="sm" onClick={requestCamera}>
                    <Icon name="camera" className="size-4" />
                    {t('startCamera')}
                  </PillButton>
                ) : undefined
              }
            />
          ) : stage === 'wizard' && current ? (
            <WizardOverlay
              step={current.step}
              phase={current.phase}
              round={current.round}
              progress={wizardRef.current?.progress(performance.now()) ?? 0}
              waiting={waiting}
              tick={wizardTick}
              onCancel={cancelWizard}
            />
          ) : (
            <StatusChip reading={camera.reading} result={result} />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!running ? (
            <PillButton onClick={requestCamera} disabled={camera.landmarker !== 'ready'}>
              <Icon name="camera" className="size-4" />
              {t('startCamera')}
            </PillButton>
          ) : (
            <>
              <PillButton variant="outline" onClick={camera.stop}>
                <Icon name="player-stop" className="size-4" />
                {t('stopCamera')}
              </PillButton>
              {stage === 'preview' ? (
                result === null ? (
                  <PillButton onClick={startWizard} disabled={!running}>
                    <Icon name="target" className="size-4" />
                    {t('startCalibration')}
                  </PillButton>
                ) : (
                  <PillButton variant="outline" onClick={startWizard}>
                    <Icon name="refresh" className="size-4" />
                    {t('recalibrate')}
                  </PillButton>
                )
              ) : null}
              {stage === 'tracking' && result ? (
                <PillButton variant="outline" onClick={restart}>
                  <Icon name="refresh" className="size-4" />
                  {t('recalibrate')}
                </PillButton>
              ) : null}
              {stage === 'wizard' ? (
                <PillButton variant="outline" onClick={cancelWizard}>
                  <Icon name="x" className="size-4" />
                  {t('cancelCalibration')}
                </PillButton>
              ) : null}
            </>
          )}
          {running ? <Badge variant="sky">{camera.deviceLabel ?? t('live')}</Badge> : null}
        </div>
        {running && stage === 'preview' && result ? (
          <p className="text-xs text-muted-foreground">{t('existingFound')}</p>
        ) : null}
        {stage === 'tracking' && result ? (
          <TrackingPanel
            result={result}
            reading={camera.reading}
            saved={saved}
            setSaved={setSaved}
          />
        ) : null}
      </Surface>

      <Surface className="flex flex-col gap-2" data-testid="calibrate-privacy">
        <h2 className="text-lg font-medium tracking-tight">{t('privacyTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('privacyBody')}</p>
      </Surface>

      {consentOpen ? (
        <CameraConsentDialog
          pending={consent.isPending}
          failed={consent.isError}
          onAccept={() => consent.mutate()}
          onDismiss={() => setConsentOpen(false)}
        />
      ) : null}
    </div>
  );
}

function CameraPlaceholder({
  icon,
  text,
  action,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  text: string;
  action?: React.ReactNode;
}) {
  const t = useTranslations('calibrate');
  return (
    <div className="absolute inset-0 grid content-center justify-items-center gap-3 p-6 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-black/5 dark:bg-white/10">
        <Icon name={icon} className="size-7 text-muted-foreground" aria-label={t('cameraIcon')} />
      </span>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}

function WizardOverlay({
  step,
  phase,
  round,
  progress,
  waiting,
  tick,
  onCancel,
}: {
  step: string;
  phase: 'HEAD' | 'GAZE' | 'DONE';
  round: number;
  progress: number;
  waiting: { kind: WaitingKind; remainingMs: number } | null;
  tick: number;
  onCancel: () => void;
}) {
  const t = useTranslations('calibrate.wizard');
  void tick; // re-render trigger only
  // Dots span the whole frame so eyes/head reach their real extremes;
  // the prompt box sits beside each dot, toward the centre, as a solid
  // card (no full-width blur bar that could cover the bottom dots).
  const positions: Record<string, { top: string; left: string; box: string }> = {
    FORWARD: { top: '50%', left: '50%', box: 'top-8 left-1/2 -translate-x-1/2' },
    LEFT: { top: '50%', left: '4%', box: 'left-8 top-1/2 -translate-y-1/2' },
    RIGHT: { top: '50%', left: '96%', box: 'right-8 top-1/2 -translate-y-1/2' },
    UP: { top: '5%', left: '50%', box: 'top-8 left-1/2 -translate-x-1/2' },
    DOWN: { top: '95%', left: '50%', box: 'bottom-8 left-1/2 -translate-x-1/2' },
    TL: { top: '6%', left: '6%', box: 'left-8 top-1/2 -translate-y-1/2' },
    TR: { top: '6%', left: '94%', box: 'right-8 top-1/2 -translate-y-1/2' },
    BL: { top: '94%', left: '6%', box: 'left-8 top-1/2 -translate-y-1/2' },
    BR: { top: '94%', left: '94%', box: 'right-8 top-1/2 -translate-y-1/2' },
  };
  const pos = positions[step] ?? positions.FORWARD;
  const waitingText = waiting
    ? waiting.kind === 'START'
      ? t('startsIn', { seconds: Math.ceil(waiting.remainingMs / 1000) })
      : waiting.kind === 'PHASE'
        ? t('phaseBreak', { seconds: Math.ceil(waiting.remainingMs / 1000) })
        : t('nextPoint')
    : null;
  return (
    <div className="absolute inset-0" data-testid="wizard-overlay">
      <button
        type="button"
        onClick={onCancel}
        className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-control bg-white/90 px-3 py-1.5 text-xs font-medium text-ink shadow-md backdrop-blur-md hover:bg-white dark:bg-[#1d1e24]/90 dark:text-white dark:hover:bg-[#1d1e24]"
      >
        <Icon name="x" className="size-3.5" />
        {t('cancel')}
      </button>
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2"
        style={{ top: pos.top, left: pos.left }}
      >
        <span
          aria-hidden="true"
          className="block size-6 rounded-full bg-ink/80 ring-4 ring-white/60 dark:bg-white/80 dark:ring-ink/40"
        />
        <div
          className={`absolute w-56 rounded-card border border-border bg-background p-3 text-foreground shadow-lg ${pos.box}`}
        >
          <p className="text-sm font-medium" role="status">
            {waitingText
              ? waitingText
              : `${phase === 'HEAD' ? t(`head.${step}`) : t(`gaze.${step}`)}${
                  phase === 'GAZE' && GAZE_ROUNDS > 1
                    ? ` · ${t('round', { round, total: GAZE_ROUNDS })}`
                    : ''
                }`}
          </p>
          <div
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div
              className="h-full rounded-full bg-ink transition-[width] duration-100 dark:bg-white"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {waitingText ? t('getReady') : t('holdHint', { seconds: HOLD_MS / 1000 })}
          </p>
        </div>
      </div>
    </div>
  );
}

function StatusChip({
  reading,
  result,
}: {
  reading: ReturnType<typeof useCalibrationCamera>['reading'];
  result: CalibrationResult | null;
}) {
  const t = useTranslations('calibrate');
  if (!reading) {
    return (
      <div className="absolute left-3 top-3" data-testid="face-status">
        <Badge variant="peach">{t('faceMissing')}</Badge>
      </div>
    );
  }
  const { headBounds, gazeBounds } = result ?? {};
  const headOk =
    !headBounds ||
    (reading.yawDeg >= headBounds.yawMin &&
      reading.yawDeg <= headBounds.yawMax &&
      reading.pitchDeg >= headBounds.pitchMin &&
      reading.pitchDeg <= headBounds.pitchMax);
  const gazeOk =
    !gazeBounds ||
    reading.isBlinking ||
    (reading.gaze.x >= 0.1 &&
      reading.gaze.x <= 0.9 &&
      reading.gaze.y >= 0.1 &&
      reading.gaze.y <= 0.9);
  return (
    <div className="absolute left-3 top-3 flex gap-2" data-testid="face-status">
      <Badge variant={reading.isBlinking ? 'sky' : 'sage'}>{t('facePresent')}</Badge>
      {result ? <Badge variant={headOk ? 'sage' : 'peach'}>{t('head')}</Badge> : null}
      {result ? <Badge variant={gazeOk ? 'sage' : 'peach'}>{t('gaze')}</Badge> : null}
    </div>
  );
}

function TrackingPanel({
  result,
  reading,
  saved,
  setSaved,
}: {
  result: CalibrationResult;
  reading: ReturnType<typeof useCalibrationCamera>['reading'];
  saved: boolean;
  setSaved: (v: boolean) => void;
}) {
  const t = useTranslations('calibrate');
  return (
    <div className="flex flex-col gap-3" data-testid="tracking-panel">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-black/10 p-3 text-sm dark:border-white/10">
          <p className="text-xs font-semibold text-muted-foreground">{t('liveReadings')}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">
            <dt className="text-muted-foreground">yaw</dt>
            <dd>{reading ? `${reading.yawDeg.toFixed(1)}°` : '—'}</dd>
            <dt className="text-muted-foreground">pitch</dt>
            <dd>{reading ? `${reading.pitchDeg.toFixed(1)}°` : '—'}</dd>
            <dt className="text-muted-foreground">gaze x</dt>
            <dd>{reading ? reading.gaze.x.toFixed(2) : '—'}</dd>
            <dt className="text-muted-foreground">gaze y</dt>
            <dd>{reading ? reading.gaze.y.toFixed(2) : '—'}</dd>
          </dl>
        </div>
        <div className="rounded-lg border border-black/10 p-3 text-sm dark:border-white/10">
          <p className="text-xs font-semibold text-muted-foreground">{t('boundsTitle')}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">
            <dt className="text-muted-foreground">yaw</dt>
            <dd>
              {result.headBounds.yawMin.toFixed(1)}° … {result.headBounds.yawMax.toFixed(1)}°
            </dd>
            <dt className="text-muted-foreground">pitch</dt>
            <dd>
              {result.headBounds.pitchMin.toFixed(1)}° … {result.headBounds.pitchMax.toFixed(1)}°
            </dd>
            <dt className="text-muted-foreground">baseline</dt>
            <dd>
              {result.headBounds.baseline.yaw.toFixed(1)}° /{' '}
              {result.headBounds.baseline.pitch.toFixed(1)}°
            </dd>
          </dl>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {saved ? t('savedLocally') : t('localOnlyNote')}
      </p>
      {!saved ? (
        <PillButton size="sm" variant="outline" className="w-fit" onClick={() => setSaved(true)}>
          {t('acknowledgeSave')}
        </PillButton>
      ) : null}
    </div>
  );
}
