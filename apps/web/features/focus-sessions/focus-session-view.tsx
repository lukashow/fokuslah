'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { APP_ROUTES, SESSION_ABORT_REASON_MAX } from '@fokuslah/shared';
import { Link, useRouter } from '@/i18n/navigation';
import { useRealtimeSocket } from '@/providers/realtime-provider';
import { SessionTaskPanel } from './session-task-panel';
import { LiveScreen } from '@/features/screen-monitoring/components/live-screen';
import { forgetHostSession, isRememberedHost, rememberHostSession } from './host-recovery';
import { clockOffsetMs, formatClock, readTimer, serverNowMs } from './timer';
import {
  sessionErrorCode,
  useAdvanceFocusSessionMutation,
  useAutoPauseMutation,
  useAutoResumeMutation,
  useClaimHostMutation,
  useEndFocusSessionMutation,
  useExtendFocusSessionMutation,
  useFocusSessionQuery,
  usePauseFocusSessionMutation,
  useResumeFocusSessionMutation,
  useSkipBreakMutation,
} from './hooks';
import type { DistractionSource } from '@fokuslah/shared';
import type { EngineOutput, MonitorStatus } from '@/features/attention-monitoring/engine/types';
import type { MonitoringComponent } from '@fokuslah/shared';
import { useSessionMonitoring } from '@/features/attention-monitoring/session/use-session-monitoring';
import { useDistractionReporter } from '@/features/attention-monitoring/session/use-distraction-reporter';
import { useAlertChime } from '@/features/attention-monitoring/session/use-alert-chime';
import { ViolationOverlay } from '@/features/attention-monitoring/session/violation-overlay';
import { MonitoringStatusChips, type ComponentStatus } from '@/features/attention-monitoring/session/monitoring-status-chips';
import { MiniWindowButton } from '@/features/attention-monitoring/session/mini-window';

export function FocusSessionView({ sessionId }: { sessionId: string }) {
  const t = useTranslations('focus.session');
  const tError = useTranslations('errors');
  const router = useRouter();
  const { socket, connected, connectionId } = useRealtimeSocket();
  const detail = useFocusSessionQuery(sessionId, connectionId);
  const pause = usePauseFocusSessionMutation();
  const resume = useResumeFocusSessionMutation();
  const extend = useExtendFocusSessionMutation();
  const skipBreak = useSkipBreakMutation();
  const end = useEndFocusSessionMutation();
  const claim = useClaimHostMutation();
  const advance = useAdvanceFocusSessionMutation();
  const [confirmingStop, setConfirmingStop] = useState(false);
  const [abortReason, setAbortReason] = useState('');
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const advancedFor = useRef<string | null>(null);
  const autoPause = useAutoPauseMutation();
  const autoResume = useAutoResumeMutation();
  const playChime = useAlertChime();

  const [violationSources, setViolationSources] = useState<DistractionSource[]>([]);
  const [violationStartedAt, setViolationStartedAt] = useState<number | null>(null);
  const [showOverlay, setShowOverlay] = useState(false);
  const [componentStatuses, setComponentStatuses] = useState<ComponentStatus[]>([]);
  const openViolations = useRef<Map<string, DistractionSource>>(new Map());

  const session = detail.data?.session;
  const screenRequired = session?.monitoringConfig.components.includes('SCREEN') === true;
  const screenGuard = useRef<(() => boolean) | null>(null);
  const registerResume = useCallback((read: (() => boolean) | null) => {
    screenGuard.current = read;
  }, []);
  const canRestart = () =>
    !screenRequired || Boolean(online && connected && screenGuard.current?.());
  const serverTime = session?.serverTime;
  const monitoringConfig = session?.monitoringConfig ?? null;
  const cameraEnabled = monitoringConfig?.components.includes('FACE') === true ||
    monitoringConfig?.components.includes('GAZE') === true ||
    monitoringConfig?.components.includes('HAND') === true;

  const reporter = useDistractionReporter(sessionId, connectionId);

  const handleEngineOutput = useCallback(
    (outputs: EngineOutput[]) => {
      for (const out of outputs) {
        switch (out.type) {
          case 'VIOLATION_STARTED': {
            openViolations.current.set(out.event.id, out.event.source);
            setViolationSources([...openViolations.current.values()]);
            setViolationStartedAt((prev) => prev ?? out.event.startedAt);
            reporter.reportStart(out.event.id, out.event.source, out.event.startedAt);
            break;
          }
          case 'VIOLATION_ENDED': {
            openViolations.current.delete(out.id);
            const remaining = [...openViolations.current.values()];
            setViolationSources(remaining);
            if (remaining.length === 0) {
              setShowOverlay(false);
              setViolationStartedAt(null);
            }
            reporter.reportEnd(out.id, out.endedAt, out.endReason);
            break;
          }
          case 'ALERT': {
            if (monitoringConfig?.alertTypes.includes('SOUND')) playChime();
            if (monitoringConfig?.alertTypes.includes('OVERLAY')) setShowOverlay(true);
            break;
          }
          case 'REQUEST_AUTO_PAUSE': {
            if (session?.isHost) {
              autoPause.mutate({
                id: sessionId,
                distractionEventId: out.distractionEventId,
                connectionId,
              });
            }
            break;
          }
          case 'REQUEST_AUTO_RESUME': {
            if (session?.isHost) {
              autoResume.mutate({ id: sessionId, connectionId });
            }
            break;
          }
          case 'STATUS': {
            setComponentStatuses((prev) => {
              const idx = prev.findIndex((s) => s.component === out.component);
              const entry: ComponentStatus = { component: out.component, status: out.status };
              if (idx >= 0) {
                const next = [...prev];
                next[idx] = entry;
                return next;
              }
              return [...prev, entry];
            });
            break;
          }
        }
      }
    },
    [sessionId, connectionId, monitoringConfig, reporter, playChime, autoPause, autoResume, session?.isHost],
  );

  const monitoring = useSessionMonitoring({
    monitoringConfig: monitoringConfig ?? {
      components: [],
      handSource: 'WEBCAM' as const,
      violationGraceSeconds: 3,
      autoPauseOnViolation: false,
      handIdleThresholdSeconds: 15,
      screenHeartbeatSeconds: 60,
      alertTypes: [],
    },
    calibration: null,
    onOutput: handleEngineOutput,
  });

  useEffect(() => {
    if (!session?.isHost || !cameraEnabled) return;
    if (session.status !== 'ACTIVE') return;
    void monitoring.start();
    return () => monitoring.stop();
  }, [session?.isHost, cameraEnabled, session?.status]);

  useEffect(() => {
    if (!session) return;
    const isFocusRunning = session.currentPhase === 'FOCUS' && session.runState === 'RUNNING';
    monitoring.setFocusActive(isFocusRunning);
  }, [session?.currentPhase, session?.runState]);

  // The offset is measured once per server snapshot; recomputing it against every
  // tick would cancel the tick itself.
  useEffect(() => {
    if (!serverTime) return;
    setOffset(clockOffsetMs(serverTime, Date.now()));
  }, [serverTime]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  // AC-SES-12 / FR-SES-11: only the tab that created (or claimed) the session has
  // the recovery record. Observers must not steal hosting just by opening the page.
  useEffect(() => {
    if (!socket || !connected) return;
    if (!isRememberedHost(sessionId)) return;
    const register = () => socket.emit('session:host', { sessionId });
    register();
    socket.on('connect', register);
    return () => {
      socket.off('connect', register);
    };
  }, [socket, connected, sessionId]);

  // Retry a refused takeover (a live host is never replaced silently).
  useEffect(() => {
    if (!socket || !connected || !session || session.status !== 'ACTIVE') return;
    if (session.isHost || !isRememberedHost(sessionId)) return;
    const register = () => socket.emit('session:host', { sessionId });
    const timer = window.setInterval(register, 5_000);
    return () => window.clearInterval(timer);
  }, [socket, connected, session?.isHost, session?.status, sessionId]);

  // BR-SES-08/§4.4: the host advances the phase when the countdown reaches zero.
  useEffect(() => {
    if (!session || session.status !== 'ACTIVE' || !session.isHost) return;
    if (session.runState === 'PAUSED') return;
    const readout = readTimer(session, serverNowMs(offset, now));
    if (readout.remainingSeconds > 0) return;
    const key = `${session.id}:${session.currentPhase}:${session.currentCycle}`;
    if (advancedFor.current === key) return;
    advancedFor.current = key;
    advance.mutate(
      {
        id: sessionId,
        expectedPhase: session.currentPhase,
        expectedCycle: session.currentCycle,
        connectionId,
      },
      { onError: () => (advancedFor.current = null) },
    );
  }, [session, offset, now, sessionId, connectionId, advance]);

  // BR-SES-13: the host refreshes liveness while it owns the timer.
  useEffect(() => {
    if (!socket || !connected || !session?.isHost || session.status !== 'ACTIVE') return;
    const beat = () => socket.emit('session:heartbeat', { sessionId });
    beat();
    const timer = window.setInterval(beat, 15_000);
    return () => window.clearInterval(timer);
  }, [socket, connected, session?.isHost, session?.status, sessionId]);

  // §8 keyboard shortcuts on the active page (ignored inside form fields).
  useEffect(() => {
    if (!session || session.status !== 'ACTIVE') return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
        return;
      if (event.code === 'Space') {
        event.preventDefault();
        if (session.runState === 'RUNNING') pause.mutate({ id: sessionId, connectionId });
        else if (canRestart()) resume.mutate({ id: sessionId, connectionId });
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'e' && session.currentPhase === 'FOCUS') {
        extend.mutate({ id: sessionId, minutes: 5, connectionId });
      }
      if (key === 's' && session.currentPhase !== 'FOCUS' && canRestart()) {
        skipBreak.mutate({ id: sessionId, connectionId });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    session,
    sessionId,
    connectionId,
    pause,
    resume,
    extend,
    skipBreak,
    online,
    connected,
    screenRequired,
  ]);

  // `session:ended` navigates the host (and observers) to the summary.
  useEffect(() => {
    if (!socket) return;
    const onEnded = (payload: { sessionId: string }) => {
      if (payload.sessionId === sessionId) {
        reporter.flush();
        monitoring.stop();
        forgetHostSession(sessionId);
        router.replace(APP_ROUTES.FOCUS_SESSION_SUMMARY(sessionId));
      }
    };
    socket.on('session:ended', onEnded);
    return () => {
      socket.off('session:ended', onEnded);
    };
  }, [socket, sessionId, router, reporter, monitoring]);

  useEffect(() => {
    if (session && session.status !== 'ACTIVE') {
      forgetHostSession(sessionId);
      router.replace(APP_ROUTES.FOCUS_SESSION_SUMMARY(sessionId));
    }
  }, [session, router, sessionId]);

  if (detail.isLoading) {
    return <p className="text-sm text-muted-foreground">{t('loading')}</p>;
  }
  if (detail.isError || !session) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('error')}
        </p>
        <Link className="text-sm text-ink dark:text-white underline" href={APP_ROUTES.FOCUS}>
          {t('backToSetup')}
        </Link>
      </div>
    );
  }

  const readout = readTimer(session, serverNowMs(offset, now));
  const running = session.runState === 'RUNNING';
  const inFocus = session.currentPhase === 'FOCUS';
  const inBreak = !inFocus;
  const extensions = [5, 10, 15] as const;
  const busy =
    !online || pause.isPending || resume.isPending || extend.isPending || skipBreak.isPending;
  const mutationError = [
    pause.error,
    resume.error,
    extend.error,
    skipBreak.error,
    claim.error,
  ].find(Boolean);

  const onPauseResume = () => {
    if (running) pause.mutate({ id: sessionId, connectionId });
    else if (canRestart()) resume.mutate({ id: sessionId, connectionId });
  };

  const handleAcknowledge = () => {
    setShowOverlay(false);
  };

  const timerDisplay = formatClock(readout.remainingSeconds);
  const miniChips = componentStatuses.map((s) => ({
    label: s.component,
    ok: s.status === 'OK',
  }));

  const statusLabel = (() => {
    if (session.runState === 'AUTO_PAUSED') return t('autoPaused');
    if (session.runState === 'PAUSED') {
      return session.pauseReason === 'HOST_LOST' ? t('hostLost') : t('paused');
    }
    return t('running');
  })();

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <section aria-label={t('timerLabel')} className="flex flex-1 flex-col gap-5">
        <header className="flex flex-col gap-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t(`phase.${session.currentPhase}`)}
          </p>
          <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
            {session.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('cycle', { current: session.currentCycle, total: session.plannedCycles })}
          </p>
          <p className="text-xs text-muted-foreground">{t('shortcuts')}</p>
        </header>

        {!online ? (
          <p role="status" className="rounded-tile bg-peach px-3 py-2 text-sm text-ink">
            {t('offline')}
          </p>
        ) : null}

        <div
          role="timer"
          aria-label={t('remainingLabel')}
          data-testid="session-remaining"
          className="rounded-card border border-black/10 bg-white/90 p-6 dark:border-white/10 dark:bg-[#1d1e24]/90 px-5 py-8 text-center"
        >
          <p className="text-7xl font-normal tracking-tight tabular-nums text-ink dark:text-white">
            {formatClock(readout.remainingSeconds)}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{statusLabel}</p>
          <div
            role="progressbar"
            aria-label={t('progressLabel')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(readout.progress * 100)}
            className="mt-4 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/15"
          >
            <div
              className="h-full rounded-full bg-ink"
              style={{ width: `${Math.round(readout.progress * 100)}%` }}
            />
          </div>
        </div>

        {cameraEnabled && componentStatuses.length > 0 && (
          <MonitoringStatusChips statuses={componentStatuses} />
        )}

        <p
          className={`rounded-tile px-3 py-2 text-sm ${session.isHost ? 'bg-black/5 dark:bg-white/10 text-ink/80 dark:text-white/80' : 'bg-amber-50 text-amber-900'}`}
          data-testid="session-host-banner"
        >
          {session.isHost ? t('host') : t('observer')}
        </p>
        {!session.isHost ? (
          <button
            type="button"
            className="w-fit rounded-control border border-black/10 dark:border-white/15 px-4 py-2 text-sm font-medium disabled:opacity-50"
            disabled={!connectionId || claim.isPending || !online}
            onClick={() => {
              if (!connectionId) return;
              claim.mutate(
                { id: sessionId, connectionId },
                { onSuccess: () => rememberHostSession(sessionId) },
              );
            }}
          >
            {t('claimHost')}
          </button>
        ) : null}

        {screenRequired && session.isHost && (
          <LiveScreen
            session={session}
            connection={connected && online ? connectionId : undefined}
            offset={offset}
            registerResume={registerResume}
          />
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="session-pause-resume"
            className="inline-flex items-center gap-2 rounded-control bg-ink px-5 py-2.5 text-sm font-medium text-white shadow-sm disabled:opacity-50"
            disabled={busy || (!running && !canRestart())}
            onClick={onPauseResume}
          >
            <Icon name={running ? 'player-pause' : 'player-play'} className="size-4" />
            {running ? t('pause') : t('resume')}
          </button>

          {inFocus ? (
            <div role="group" aria-label={t('extendGroup')} className="flex gap-1">
              {extensions.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  className="rounded-control border border-black/10 bg-white/80 px-4 py-2.5 text-ink outline-none focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white text-sm font-medium disabled:opacity-50"
                  disabled={busy}
                  onClick={() => extend.mutate({ id: sessionId, minutes, connectionId })}
                >
                  +{minutes}
                </button>
              ))}
            </div>
          ) : null}

          {inBreak ? (
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-control border border-black/10 dark:border-white/15 px-4 py-2 text-sm font-medium disabled:opacity-50"
              disabled={busy || !canRestart()}
              onClick={() => {
                if (canRestart()) skipBreak.mutate({ id: sessionId, connectionId });
              }}
            >
              <Icon name="player-skip-forward" className="size-4" />
              {t('skipBreak')}
            </button>
          ) : null}

          <button
            type="button"
            data-testid="session-stop"
            className="inline-flex items-center gap-2 rounded-control border border-black/10 dark:border-white/15 border-red-300 px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 disabled:opacity-50"
            disabled={end.isPending || !online}
            onClick={() => setConfirmingStop(true)}
          >
            <Icon name="player-stop" className="size-4" />
            {t('stop')}
          </button>

          {cameraEnabled && (
            <MiniWindowButton
              timerDisplay={timerDisplay}
              statusChips={miniChips}
            />
          )}
        </div>

        {mutationError ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {tError.has(sessionErrorCode(mutationError))
              ? tError(sessionErrorCode(mutationError))
              : tError('GENERIC')}
          </p>
        ) : null}
        {end.isError ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {tError.has(sessionErrorCode(end.error))
              ? tError(sessionErrorCode(end.error))
              : tError('GENERIC')}
          </p>
        ) : null}
      </section>

      <SessionTaskPanel
        sessionId={sessionId}
        connectionId={connectionId}
        currentTaskId={session.currentTaskId}
      />

      {showOverlay && violationSources.length > 0 && violationStartedAt !== null && (
        <ViolationOverlay
          sources={violationSources}
          startedAt={violationStartedAt}
          onAcknowledge={handleAcknowledge}
        />
      )}

      {confirmingStop ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stop-session-title"
          className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
        >
          <div className="flex w-full max-w-sm flex-col gap-3 rounded-tile bg-white p-5">
            <h2 id="stop-session-title" className="text-lg font-semibold text-ink dark:text-white">
              {t('stopTitle')}
            </h2>
            <p className="text-sm text-muted-foreground">{t('stopBody')}</p>
            {session.liveMetrics.plannedFocusSeconds > 0 &&
            session.liveMetrics.focusSeconds / session.liveMetrics.plannedFocusSeconds < 0.5 ? (
              <label className="flex flex-col gap-1 text-sm text-ink/80 dark:text-white/80">
                {t('abortReason.label')}
                <textarea
                  className="rounded-control border border-black/10 bg-white/80 px-4 py-2.5 text-ink outline-none focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white text-sm"
                  rows={2}
                  maxLength={SESSION_ABORT_REASON_MAX}
                  placeholder={t('abortReason.placeholder')}
                  value={abortReason}
                  onChange={(event) => setAbortReason(event.target.value)}
                />
              </label>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="rounded-control border border-black/10 dark:border-white/15 px-4 py-2 text-sm font-medium"
                onClick={() => setConfirmingStop(false)}
              >
                {t('stopCancel')}
              </button>
              <button
                type="button"
                data-testid="session-stop-confirm"
                className="rounded-control bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                disabled={end.isPending || !online}
                onClick={() => {
                  reporter.flush();
                  monitoring.stop();
                  end.mutate(
                    {
                      id: sessionId,
                      connectionId,
                      ...(abortReason.trim() ? { abortReasonText: abortReason.trim() } : {}),
                    },
                    {
                      onSuccess: () => {
                        forgetHostSession(sessionId);
                        router.push(APP_ROUTES.FOCUS_SESSION_SUMMARY(sessionId));
                      },
                    },
                  );
                }}
              >
                {t('stopConfirm')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
