'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence } from 'framer-motion';
import { ModalOverlay, ModalPanel } from '@/components/motion/dashboard-motion';
import { Icon } from '@fokuslah/ui';
import { APP_ROUTES, ADVANCE_TOLERANCE_SECONDS, SESSION_ABORT_REASON_MAX } from '@fokuslah/shared';
import { Link, useRouter } from '@/i18n/navigation';
import { useRealtimeSocket } from '@/providers/realtime-provider';
import { useUiStore } from '@/stores/ui';
import { FocusSessionScene } from './components/focus-session-scene';
import { SessionPreparationDialog } from './components/session-preparation-dialog';
import { SceneDrawerHeader } from '@/features/ambience/components/scene-drawers';
import { SessionHabits } from '@/features/habits';
import { PageSkeleton } from '@/components/design/skeleton';
import { LiveScreen } from '@/features/screen-monitoring/components/live-screen';
import { LiveFace } from '@/features/attention-monitoring/components/live-face';
import { LockdownWarningBanner } from '@/features/enforcement/lockdown-warning-banner';
import { getAuthStore } from '@/stores/auth';
import { usePreferencesQuery } from '@/features/users';
import { forgetHostSession, isRememberedHost, rememberHostSession } from './host-recovery';
import { clockOffsetMs, formatClock, readTimer, serverNowMs } from './timer';
import { useSessionSounds } from './session-sounds';
import {
  sessionErrorCode,
  useAdvanceFocusSessionMutation,
  useClaimHostMutation,
  useEndFocusSessionMutation,
  useExtendFocusSessionMutation,
  useFocusSessionQuery,
  usePauseFocusSessionMutation,
  useResumeFocusSessionMutation,
  useSkipBreakMutation,
} from './hooks';

export function FocusSessionView({ sessionId }: { sessionId: string }) {
  const t = useTranslations('focus.session');
  const tError = useTranslations('errors');
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { socket, connected, connectionId } = useRealtimeSocket();
  const detail = useFocusSessionQuery(sessionId, connectionId);
  const preferences = usePreferencesQuery();
  const pause = usePauseFocusSessionMutation();
  const resume = useResumeFocusSessionMutation();
  const extend = useExtendFocusSessionMutation();
  const skipBreak = useSkipBreakMutation();
  const end = useEndFocusSessionMutation();
  const claim = useClaimHostMutation();
  const advance = useAdvanceFocusSessionMutation();
  const [confirmingStop, setConfirmingStop] = useState(false);
  const [confirmingSkip, setConfirmingSkip] = useState(false);
  const preparingParam = searchParams.get('prepare') === '1';
  const [preparing, setPreparing] = useState(preparingParam);
  const [screenMonitoring, setScreenMonitoring] = useState(false);
  const [faceMonitoring, setFaceMonitoring] = useState(false);
  const [observerPromptReady, setObserverPromptReady] = useState(false);
  const [abortReason, setAbortReason] = useState('');
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const advancedFor = useRef<string | null>(null);
  const requestedPreparationPause = useRef(false);

  useEffect(() => {
    if (preparingParam) setPreparing(true);
  }, [preparingParam]);

  const session = detail.data?.session;
  const rememberedHost = isRememberedHost(sessionId);
  const sessionIsHost = session?.isHost;
  const sessionKey = session?.id;
  useEffect(() => {
    setObserverPromptReady(false);
    if (!sessionKey || sessionIsHost) return;
    // A remembered host on reload may still be claiming the timer; give that
    // socket round trip a moment before asking the user to switch/end.
    const timer = window.setTimeout(() => setObserverPromptReady(true), rememberedHost ? 1_500 : 0);
    return () => window.clearTimeout(timer);
  }, [rememberedHost, sessionIsHost, sessionKey]);

  const preparingNow = preparing && session?.status === 'ACTIVE' && session.isHost === true;
  const screenRequired = session?.monitoringConfig.components.includes('SCREEN') === true;
  const faceRequired =
    session?.monitoringConfig.components.includes('FACE') === true ||
    session?.monitoringConfig.components.includes('GAZE') === true;
  const screenGuard = useRef<(() => boolean) | null>(null);
  const registerResume = useCallback((read: (() => boolean) | null) => {
    screenGuard.current = read;
  }, []);
  const canRestart = () =>
    !screenRequired || Boolean(online && connected && screenGuard.current?.());
  // A restored extension may enable Resume. It must never enable another restart path.
  const canSkipBreak = () => session?.pauseReason !== 'EXTENSION_DISCONNECTED' && canRestart();
  const serverTime = session?.serverTime;

  // The offset is measured once per server snapshot; recomputing it against every
  // tick would cancel the tick itself.
  useEffect(() => {
    if (!serverTime) return;
    setOffset(clockOffsetMs(serverTime, Date.now()));
  }, [serverTime]);

  // The preparation overlay runs on the active screen but the server clock must
  // not consume focus time. Pause on arrival, then resume when the buffer ends.
  useEffect(() => {
    if (!preparingNow) {
      requestedPreparationPause.current = false;
      return;
    }
    if (session?.runState !== 'RUNNING' || requestedPreparationPause.current) return;
    requestedPreparationPause.current = true;
    pause.mutate({ id: sessionId, ...(connectionId ? { connectionId } : {}) });
  }, [preparingNow, session?.runState, sessionId, connectionId, pause]);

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
      if (
        event.defaultPrevented ||
        (target instanceof HTMLElement &&
          target.closest('input, textarea, select, button, a, [contenteditable="true"]'))
      )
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
      if (key === 's' && session.status === 'ACTIVE') {
        const live = readTimer(session, serverNowMs(offset, now));
        const allowed =
          session.currentPhase === 'FOCUS'
            ? session.runState === 'RUNNING' &&
              session.pauseReason !== 'EXTENSION_DISCONNECTED' &&
              live.remainingSeconds <= ADVANCE_TOLERANCE_SECONDS
            : canSkipBreak();
        if (allowed) setConfirmingSkip(true);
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
        forgetHostSession(sessionId);
        router.replace(APP_ROUTES.FOCUS_SESSION_SUMMARY(sessionId));
      }
    };
    socket.on('session:ended', onEnded);
    return () => {
      socket.off('session:ended', onEnded);
    };
  }, [socket, sessionId, router]);

  useEffect(() => {
    if (session && session.status !== 'ACTIVE') {
      forgetHostSession(sessionId);
      router.replace(APP_ROUTES.FOCUS_SESSION_SUMMARY(sessionId));
    }
  }, [session, router, sessionId]);

  // Warn before a reload, close or external navigation loses the active timer.
  // Observers may close freely: their tab does not own the session clock.
  useEffect(() => {
    if (session?.status !== 'ACTIVE' || !session.isHost) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [session?.status, session?.isHost]);

  // If the host confirms leaving, end the session server-side with a keepalive
  // request so the next visit cannot see a ghost active session.
  useEffect(() => {
    if (session?.status !== 'ACTIVE' || !session.isHost) return;
    let sent = false;
    const endOnExit = (event: PageTransitionEvent) => {
      if (event.persisted || sent) return;
      sent = true;
      forgetHostSession(sessionId);
      const token = getAuthStore().getState().session?.accessToken;
      if (!token) return;
      void fetch(`/api/v1/focus-sessions/${sessionId}/end`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'X-Client-Type': 'WEB',
        },
        body: '{}',
        keepalive: true,
      }).catch(() => undefined);
    };
    window.addEventListener('pagehide', endOnExit);
    return () => window.removeEventListener('pagehide', endOnExit);
  }, [session?.status, session?.isHost, sessionId]);

  // Immersive mode: the navigation chrome hides while the timer runs and
  // returns on pause, end or navigation (route change resets the store).
  const setImmersive = useUiStore((s) => s.setImmersive);
  const immersiveNow = session?.status === 'ACTIVE' && session?.runState === 'RUNNING';
  useEffect(() => {
    setImmersive(immersiveNow);
    return () => setImmersive(false);
  }, [immersiveNow, setImmersive]);

  const soundNow = serverNowMs(offset, now);
  const sounds = useSessionSounds({
    session,
    distractions: detail.data?.distractions,
    remainingSeconds: session ? readTimer(session, soundNow).remainingSeconds : 0,
    nowMs: soundNow,
    volume: preferences.data?.notificationSettings.volume,
    suppressStart: preparingNow,
  });

  const finishPreparation = () => {
    const done = () => {
      setPreparing(false);
      router.replace(APP_ROUTES.FOCUS_SESSION(sessionId));
      sounds.playStart();
    };
    if (session?.runState === 'PAUSED') {
      resume.mutate(
        { id: sessionId, ...(connectionId ? { connectionId } : {}) },
        {
          onSuccess: done,
          onError: () => {
            setPreparing(false);
            router.replace(APP_ROUTES.FOCUS_SESSION(sessionId));
          },
        },
      );
      return;
    }
    done();
  };

  const quitPreparation = () => {
    setPreparing(false);
    router.replace(APP_ROUTES.FOCUS_SESSION(sessionId));
    end.mutate({ id: sessionId, ...(connectionId ? { connectionId } : {}) });
  };

  if (detail.isLoading) {
    return <PageSkeleton label={t('loading')} />;
  }
  if (detail.isError || !session) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('error')}
        </p>
        <Link
          prefetch
          className="text-sm text-ink dark:text-white underline"
          href={APP_ROUTES.FOCUS}
        >
          {t('backToSetup')}
        </Link>
      </div>
    );
  }

  const readout = readTimer(session, serverNowMs(offset, now));
  // Wall-clock time of the next phase transition (rest or focus).
  const etaMs = serverNowMs(offset, now) + readout.remainingSeconds * 1000;
  const etaClock = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(etaMs);
  const running = session.runState === 'RUNNING';
  const immersive = session.status === 'ACTIVE' && session.runState === 'RUNNING';
  const inFocus = session.currentPhase === 'FOCUS';
  // BR-SES-08 (5-minute tolerance): `advance` is only accepted in the last
  // minutes of a focus phase; breaks may be skipped at any time.
  const skipAllowed = inFocus
    ? session.runState === 'RUNNING' &&
      session.pauseReason !== 'EXTENSION_DISCONNECTED' &&
      readout.remainingSeconds <= ADVANCE_TOLERANCE_SECONDS
    : canSkipBreak();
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
  const observerBusy = claim.isPending || end.isPending || !online;
  const observerError = claim.error ?? end.error;

  const onPauseResume = () => {
    if (running) pause.mutate({ id: sessionId, connectionId });
    else if (canRestart()) resume.mutate({ id: sessionId, connectionId });
  };

  const statusLabel = (() => {
    // The phase is the status while running; pause states replace it.
    const phase = t(`phase.${session.currentPhase}`);
    if (session.runState === 'AUTO_PAUSED') return t('autoPaused');
    if (session.runState === 'PAUSED') {
      return session.pauseReason === 'HOST_LOST' ? t('hostLost') : t('paused');
    }
    return phase;
  })();

  return (
    <div className="flex flex-col">
      <FocusSessionScene
        session={session}
        immersive={immersive}
        connectionId={connectionId}
        header={
          <header className="flex flex-col gap-1">
            <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
              {session.name}
            </h1>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground dark:text-white">
              <span>
                {t('cycle', { current: session.currentCycle, total: session.plannedCycles })}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {inFocus ? t('etaRest', { time: etaClock }) : t('etaFocus', { time: etaClock })}
              </span>
            </p>
          </header>
        }
        renderFaceHud={
          faceRequired && session.isHost
            ? (details) => (
                <LiveFace
                  session={session}
                  connectionId={connected && online ? connectionId : undefined}
                  offset={offset}
                  details={details}
                  onAlert={sounds.playLoseFocus}
                  onMonitoringChange={setFaceMonitoring}
                  preparationPaused={preparingNow}
                />
              )
            : undefined
        }
        renderScreenHud={
          screenRequired && session.isHost
            ? (details) => (
                <LiveScreen
                  session={session}
                  connection={connected && online ? connectionId : undefined}
                  offset={offset}
                  registerResume={registerResume}
                  details={details}
                  onAlert={sounds.playLoseFocus}
                  onMonitoringChange={setScreenMonitoring}
                  preparationPaused={preparingNow}
                />
              )
            : undefined
        }
        monitoring={{
          ...(screenRequired ? { screen: screenMonitoring } : {}),
          ...(faceRequired ? { face: faceMonitoring } : {}),
        }}
        habitsDrawer={
          <SceneHabitsDrawer>
            <SessionHabits session={session} nowMs={serverNowMs(offset, now)} />
          </SceneHabitsDrawer>
        }
      >
        <section aria-label={t('timerLabel')} className="relative z-10 flex flex-1 flex-col gap-5">
          {!online ? (
            <p role="status" className="rounded-tile bg-peach px-3 py-2 text-sm text-ink">
              {t('offline')}
            </p>
          ) : null}

          <div className="flex w-full max-w-md flex-col gap-3">
            <div
              role="timer"
              aria-label={t('remainingLabel')}
              data-testid="session-remaining"
              className="flex flex-col rounded-card border border-black/10 bg-white/90 px-5 py-8 my-8 dark:border-white/10 dark:bg-[#1d1e24]/90"
            >
              <p
                className={`text-center text-7xl font-normal tracking-tight tabular-nums text-ink dark:text-white ${
                  running ? '' : 'animate-pulse'
                }`}
              >
                {formatClock(readout.remainingSeconds)}
              </p>
              <p className="mt-2 text-center text-sm text-muted-foreground">{statusLabel}</p>
              <div
                role="progressbar"
                aria-label={t('progressLabel')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(readout.progress * 100)}
                className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15"
              >
                <div
                  className="h-full rounded-full bg-ink"
                  style={{ width: `${Math.round(readout.progress * 100)}%` }}
                />
              </div>

              <div
                role="group"
                aria-label={t('extendGroup')}
                className="mt-5 grid grid-cols-4 gap-2"
              >
                {extensions.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    className="rounded-lg border border-black/10 bg-white/80 px-4 py-2.5 text-ink outline-none focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white text-sm font-medium disabled:opacity-50"
                    disabled={busy || !inFocus}
                    onClick={() => extend.mutate({ id: sessionId, minutes, connectionId })}
                  >
                    +{minutes}
                  </button>
                ))}
                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-black/10 bg-white/80 px-4 py-2.5 text-sm font-medium text-ink outline-none focus:border-ink disabled:opacity-50 dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white"
                  disabled={busy || !skipAllowed}
                  title={skipAllowed ? undefined : t('skipNotDue')}
                  onClick={() => setConfirmingSkip(true)}
                >
                  <Icon name="player-skip-forward" className="size-4" />
                  {t('skip')}
                </button>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="session-pause-resume"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-ink px-5 py-2.5 text-sm font-medium text-white shadow-sm disabled:opacity-50 dark:bg-white dark:text-ink"
                  disabled={busy || (!running && !canRestart())}
                  onClick={onPauseResume}
                >
                  <Icon name={running ? 'player-pause' : 'player-play'} className="size-4" />
                  {running ? t('pause') : t('resume')}
                </button>
                <button
                  type="button"
                  data-testid="session-stop"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-300 border-black/10 px-4 py-2 text-sm font-medium text-red-600 dark:border-red-400/40 dark:text-red-400 disabled:opacity-50"
                  disabled={end.isPending || !online}
                  onClick={() => setConfirmingStop(true)}
                >
                  <Icon name="player-stop" className="size-4" />
                  {t('stop')}
                </button>
              </div>
            </div>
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

          <LockdownWarningBanner
            sessionId={sessionId}
            isHost={session.isHost}
            active={session.status === 'ACTIVE'}
          />
        </section>
      </FocusSessionScene>

      <AnimatePresence>
        {confirmingStop ? (
          <ModalOverlay
            role="dialog"
            aria-modal="true"
            aria-labelledby="stop-session-title"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/40 bg-blur-sm p-4"
          >
            <ModalPanel className="flex w-full max-w-sm flex-col gap-3 rounded-tile bg-white dark:bg-[#121316] p-5">
              <h2
                id="stop-session-title"
                className="text-lg font-semibold text-ink dark:text-white"
              >
                {t('stopTitle')}
              </h2>
              <p className="text-sm text-muted-foreground">{t('stopBody')}</p>
              {session.liveMetrics.plannedFocusSeconds > 0 &&
              session.liveMetrics.focusSeconds / session.liveMetrics.plannedFocusSeconds < 0.5 ? (
                <label className="flex flex-col gap-1 text-sm text-ink/80 dark:text-white/80">
                  {t('abortReason.label')}
                  <textarea
                    className="rounded-lg border border-black/10 bg-white/80 px-4 py-2.5 text-ink outline-none focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white text-sm"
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
                  onClick={() =>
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
                    )
                  }
                >
                  {t('stopConfirm')}
                </button>
              </div>
            </ModalPanel>
          </ModalOverlay>
        ) : null}

        {confirmingSkip ? (
          <ModalOverlay
            role="dialog"
            aria-modal="true"
            aria-labelledby="skip-session-title"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/40 bg-blur-sm p-4"
          >
            <ModalPanel className="flex w-full max-w-sm flex-col gap-3 rounded-tile bg-white p-5 dark:bg-[#121316]">
              <h2
                id="skip-session-title"
                className="text-lg font-semibold text-ink dark:text-white"
              >
                {t('skipTitle')}
              </h2>
              <p className="text-sm text-muted-foreground">
                {inFocus
                  ? t('skipBodyFocus', { time: formatClock(readout.remainingSeconds) })
                  : t('skipBodyBreak', { time: formatClock(readout.remainingSeconds) })}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="rounded-control border border-black/10 px-4 py-2 text-sm font-medium dark:border-white/15"
                  onClick={() => setConfirmingSkip(false)}
                >
                  {t('skipCancel')}
                </button>
                <button
                  type="button"
                  data-testid="session-skip-confirm"
                  className="rounded-control bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-ink"
                  disabled={busy || !online || !skipAllowed}
                  onClick={() => {
                    setConfirmingSkip(false);
                    if (inFocus) {
                      // Advancing skips the remaining focus phase into the break.
                      advance.mutate(
                        {
                          id: sessionId,
                          expectedPhase: session.currentPhase,
                          expectedCycle: session.currentCycle,
                          connectionId,
                        },
                        { onError: () => (advancedFor.current = null) },
                      );
                    } else if (canSkipBreak()) {
                      skipBreak.mutate({ id: sessionId, connectionId });
                    }
                  }}
                >
                  {t('skipConfirm')}
                </button>
              </div>
            </ModalPanel>
          </ModalOverlay>
        ) : null}

        {preparingNow ? (
          <SessionPreparationDialog
            busy={pause.isPending || resume.isPending || end.isPending}
            waitingForPause={session.runState === 'RUNNING' && !pause.isError}
            onReady={finishPreparation}
            onQuit={quitPreparation}
          />
        ) : null}

        {!session.isHost && observerPromptReady ? (
          <ModalOverlay
            role="dialog"
            aria-modal="true"
            aria-labelledby="observer-session-title"
            aria-describedby="observer-session-body"
            data-testid="observer-session-dialog"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/60 bg-blur-sm p-4"
          >
            <ModalPanel className="flex w-full max-w-md flex-col gap-4 rounded-tile bg-white p-6 dark:bg-[#1d1e24]">
              <div>
                <h2
                  id="observer-session-title"
                  className="text-2xl font-semibold tracking-tight text-ink dark:text-white"
                >
                  {t('observerTitle')}
                </h2>
                <p id="observer-session-body" className="mt-1 text-sm text-muted-foreground">
                  {t('observerBody')}
                </p>
              </div>
              {observerError ? (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {tError.has(sessionErrorCode(observerError))
                    ? tError(sessionErrorCode(observerError))
                    : tError('GENERIC')}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="rounded-control border border-red-300 px-4 py-2 text-sm font-medium text-red-600 disabled:opacity-50 dark:border-red-400/40 dark:text-red-400"
                  disabled={observerBusy}
                  onClick={() =>
                    end.mutate({
                      id: sessionId,
                      ...(connectionId ? { connectionId } : {}),
                    })
                  }
                >
                  {end.isPending ? t('observerEnding') : t('observerEnd')}
                </button>
                <button
                  type="button"
                  className="rounded-control bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-ink"
                  disabled={observerBusy || !connectionId}
                  onClick={() => {
                    if (!connectionId) return;
                    claim.mutate(
                      { id: sessionId, connectionId },
                      { onSuccess: () => rememberHostSession(sessionId) },
                    );
                  }}
                >
                  {claim.isPending ? t('observerSwitching') : t('observerSwitch')}
                </button>
              </div>
            </ModalPanel>
          </ModalOverlay>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** Drawer wrapper for the due-habits panel (fifth HUD widget). */
function SceneHabitsDrawer({ children }: { children: React.ReactNode }) {
  const t = useTranslations('focus.scene');
  return (
    <div className="flex w-full flex-col gap-2 p-4">
      <SceneDrawerHeader title={t('drawer.habits')} />
      {children}
    </div>
  );
}
