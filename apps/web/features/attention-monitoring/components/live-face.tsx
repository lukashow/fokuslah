'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import type { FocusSessionState } from '@fokuslah/schemas';
import { HEAD_MARGIN_DEGREES } from '@fokuslah/shared';
import { Badge, PillButton, Surface } from '@/components/design';
import { ModalOverlay, ModalPanel } from '@/components/motion/dashboard-motion';
import { gazeTest } from '@/features/attention-monitoring/engine/camera';
import {
  useWebcamRuntime,
  violationSeconds,
} from '@/features/attention-monitoring/use-webcam-runtime';

/**
 * The in-session face & eye tracking HUD widget. It keeps the webcam runtime
 * mounted (so violations are still detected with the drawer closed), shows a
 * compact status line in the scene header, and portals the live preview and
 * readings into the scene drawer.
 */
export function LiveFace({
  session,
  connectionId,
  offset,
  details,
  preparationPaused,
  onAlert,
}: {
  session: FocusSessionState;
  connectionId: string | undefined;
  offset: number;
  details: HTMLDivElement | null;
  preparationPaused: boolean;
  onAlert?: () => void;
}) {
  const t = useTranslations('focus.face');
  const runtime = useWebcamRuntime({
    session,
    connectionId,
    offset,
    preparationPaused,
    onAlert,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const reading = runtime.camera.reading;
  const headBounds = runtime.calibration?.headBounds;
  const headInRange =
    reading && headBounds
      ? reading.yawDeg >= headBounds.yawMin - HEAD_MARGIN_DEGREES &&
        reading.yawDeg <= headBounds.yawMax + HEAD_MARGIN_DEGREES &&
        reading.pitchDeg >= headBounds.pitchMin - HEAD_MARGIN_DEGREES &&
        reading.pitchDeg <= headBounds.pitchMax + HEAD_MARGIN_DEGREES
      : null;
  const gazeCheck = runtime.calibration?.gazeBounds
    ? gazeTest(runtime.calibration.gazeBounds)
    : null;
  const gazeInRange = reading && gazeCheck ? gazeCheck(reading.gaze) : null;
  const violation = runtime.violation;
  const showDialog =
    violation !== null &&
    session.monitoringConfig.alertTypes.includes('OVERLAY') &&
    !runtime.snoozed;
  const inFocus =
    reading !== null && headInRange !== false && (!runtime.gazeEnabled || gazeInRange !== false);
  const status = !runtime.monitoring
    ? t('status.paused')
    : runtime.camera.state.kind === 'error'
      ? t('status.cameraError')
      : runtime.camera.landmarker === 'loading'
        ? t('status.loading')
        : !reading
          ? t('status.absent')
          : headInRange === false
            ? t('status.headOut')
            : runtime.gazeEnabled && gazeInRange === false
              ? t('status.gazeOut')
              : t('status.inFocus');
  const elapsed = violation ? violationSeconds(violation.since, offset, now) : 0;

  return (
    <>
      <section
        aria-label={t('title')}
        data-testid="face-live-hud"
        className="w-fit max-w-full rounded-tile border bg-background/90 p-2 text-sm"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={runtime.monitoring && inFocus ? 'sage' : 'peach'}>{t('eyebrow')}</Badge>
          <p role="status">{status}</p>
          {violation ? (
            <span className="text-xs font-medium text-red-600 dark:text-red-400">
              {t('violationActive', { seconds: elapsed })}
            </span>
          ) : null}
        </div>
      </section>

      {details &&
        createPortal(
          <Surface className="grid justify-items-start gap-3" aria-labelledby="face-live-title">
            <h2 className="text-lg font-semibold" id="face-live-title">
              {t('title')}
            </h2>

            <div className="relative aspect-video w-full overflow-hidden rounded-tile bg-black/80">
              <video
                ref={(element) => {
                  runtime.camera.videoRef.current = element;
                  runtime.camera.attach(element);
                }}
                playsInline
                muted
                className="size-full scale-x-[-1] object-cover"
                data-testid="face-live-video"
                style={{
                  visibility: runtime.camera.state.kind === 'running' ? 'visible' : 'hidden',
                }}
              />
              {!reading ? (
                <p className="absolute inset-0 grid place-items-center p-4 text-center text-xs text-white/80">
                  {runtime.camera.state.kind === 'error'
                    ? t(`cameraError.${runtime.camera.state.reason}`)
                    : runtime.camera.landmarker === 'loading'
                      ? t('status.loading')
                      : t('status.absent')}
                </p>
              ) : null}
              <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white">
                {t('live')}
              </span>
            </div>

            <dl className="grid w-full grid-cols-2 gap-x-4 gap-y-1 text-sm tabular-nums">
              <dt className="text-muted-foreground">{t('data.face')}</dt>
              <dd>{reading ? t('data.visible') : t('data.missing')}</dd>
              <dt className="text-muted-foreground">{t('data.head')}</dt>
              <dd>
                {reading ? `${reading.yawDeg.toFixed(1)}° / ${reading.pitchDeg.toFixed(1)}°` : '—'}
                {headInRange === false ? (
                  <span className="text-red-600 dark:text-red-400"> · {t('data.outOfRange')}</span>
                ) : null}
              </dd>
              <dt className="text-muted-foreground">{t('data.gaze')}</dt>
              <dd>
                {reading ? `${reading.gaze.x.toFixed(2)} / ${reading.gaze.y.toFixed(2)}` : '—'}
                {gazeInRange === false ? (
                  <span className="text-red-600 dark:text-red-400"> · {t('data.outOfRange')}</span>
                ) : null}
              </dd>
              <dt className="text-muted-foreground">{t('data.monitoring')}</dt>
              <dd>{runtime.monitoring ? t('data.active') : t('data.paused')}</dd>
            </dl>

            {violation ? (
              <p className="text-sm text-red-600 dark:text-red-400">
                {t('violationActive', { seconds: elapsed })}
              </p>
            ) : null}
            {runtime.error ? (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {t('syncError')}
              </p>
            ) : null}
            {runtime.camera.state.kind === 'error' ? (
              <PillButton size="sm" variant="outline" onClick={runtime.retry}>
                {t('retryCamera')}
              </PillButton>
            ) : null}
            <p className="text-xs text-muted-foreground">{t('privacy')}</p>
          </Surface>,
          details,
        )}

      {showDialog && violation ? (
        <ModalOverlay
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="face-violation-title"
          aria-describedby="face-violation-body"
          data-testid="face-violation-dialog"
          className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-4 backdrop-blur-sm"
        >
          <ModalPanel className="flex w-full max-w-md flex-col gap-4 rounded-tile bg-white p-6 dark:bg-[#1d1e24]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
                {t('eyebrow')}
              </p>
              <h2
                id="face-violation-title"
                className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-white"
              >
                {t('violation.title')}
              </h2>
              <p id="face-violation-body" className="mt-1 text-sm text-muted-foreground">
                {t('violation.body', { seconds: elapsed })}
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="rounded-control border border-black/10 px-4 py-2 text-sm font-medium text-ink outline-none focus:border-ink dark:border-white/15 dark:text-white dark:focus:border-white"
                onClick={() => runtime.snooze(1)}
              >
                {t('violation.snooze')}
              </button>
              <button
                type="button"
                className="rounded-control bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-ink"
                onClick={runtime.acknowledge}
              >
                {t('violation.back')}
              </button>
            </div>
          </ModalPanel>
        </ModalOverlay>
      ) : null}
    </>
  );
}
