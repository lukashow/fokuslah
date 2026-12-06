'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { FocusSessionState, UserPreferences } from '@fokuslah/schemas';
import { SCREEN_HEARTBEAT_SECONDS } from '@fokuslah/shared';
import { ViolationEngine } from '@/features/attention-monitoring/engine/violation-engine';
import { focusSessionKeys } from '@/features/focus-sessions/keys';
import { getAuthStore } from '@/stores/auth';
import { useScreenQuota, uploadScreen, screenPrefsKey } from './api/screen-checks';
import { ScreenEvents } from './api/screen-events';
import { ScreenHost, type ScreenHostState, type ScreenHostGate } from './capture';
import type { useShareControl } from './use-share-control';
import { listenScreenStop, listenTargetChange } from './screen-consent';
import { reviewedBoundDetector } from './capture/model-free-detector';
import { createSiglipDetector } from './capture/siglip-detector';
type Control = ReturnType<typeof useShareControl>;

/** Called only by the active SCREEN host; there is no observer scheduler. */
export function useScreenRuntime(
  s: FocusSessionState,
  c: Control,
  consent: boolean | undefined,
  offset: number,
  targetDomains?: ReadonlySet<string>,
  targetCatalog?: readonly unknown[],
  onAlert?: () => void,
  preparationPaused?: boolean,
) {
  const quota = useScreenQuota(true),
    q = useQueryClient(),
    [status, setStatus] = useState<ScreenHostState | null>(null);
  const [violation, setViolation] = useState<{
      since: number;
      source: 'SCREEN_IRRELEVANT' | 'DISTRACTING_SITE';
      category: NonNullable<ScreenHostState['lastCheck']>['category'];
    } | null>(null),
    [error, setError] = useState(false);
  const latest = useRef({
    s,
    c,
    consent,
    offset,
    quota,
    targetDomains,
    targetCatalog,
    onAlert,
    preparationPaused,
  });
  latest.current = {
    s,
    c,
    consent,
    offset,
    quota,
    targetDomains,
    targetCatalog,
    onAlert,
    preparationPaused,
  };
  const acknowledge = useRef<() => void>(() => undefined);
  const refresh = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    const { share, owner, scope, source } = c;
    // CR-0024: browser-only is the only mode. The sampler, veto worker, heartbeat
    // and upload path run directly on the consented share; there is no tab
    // subscription, enrichment channel or privacy witness.
    if (!share || !owner || !scope.connection) return;
    let alive = true,
      focus = false,
      settings = s.monitoringConfig,
      revision = 0;
    let previous: readonly unknown[] = [];
    const now = () => Date.now() + latest.current.offset;
    let detectorProbe = false;
    let decidingTab: AbortController | undefined;
    const engine = new ViolationEngine({
      now,
      nextId: () => crypto.randomUUID(),
      isTargetDomain: (domain) => latest.current.targetDomains?.has(domain) === true,
      mayDecideTab: () => false,
    });
    const episodes = new Map<string, NonNullable<typeof violation>>();
    engine.configure({ ...settings, components: ['SCREEN'] }, null);
    const prefsKey = screenPrefsKey(owner);
    const verifiedConsent = () => {
      const prefs = q.getQueryState<UserPreferences>(prefsKey);
      return (
        prefs?.status === 'success' &&
        !prefs.isInvalidated &&
        prefs.fetchStatus === 'idle' &&
        !!prefs.data?.screenConsentAt
      );
    };
    const live = () =>
      alive &&
      latest.current.consent === true &&
      latest.current.preparationPaused !== true &&
      verifiedConsent() &&
      share.isLive() &&
      latest.current.s.isHost &&
      latest.current.s.hostConnected &&
      latest.current.s.status === 'ACTIVE' &&
      latest.current.s.currentPhase === 'FOCUS' &&
      latest.current.s.runState !== 'PAUSED' &&
      !!source.read(scope).fallbackLease &&
      latest.current.c.ready() &&
      getAuthStore().getState().session?.userId === owner;
    const checksPaused = () => c.lease.checksPaused(owner, s.id);
    const sink = new ScreenEvents(
      s.id,
      scope.connection,
      () => {
        if (alive) setError(true);
      },
      () => {
        void q.invalidateQueries({ queryKey: focusSessionKeys.detail(s.id, scope.connection) });
      },
      live,
      () => getAuthStore().getState().session?.userId === owner,
    );
    const output = (
      events: Parameters<ScreenEvents['deliver']>[0],
      accepted?: ScreenHostState['lastCheck'],
    ) => {
      if (alive) {
        if (accepted) {
          void q.invalidateQueries({ queryKey: ['screen-quota', owner] });
          void q.invalidateQueries({ queryKey: ['screen-history', owner, s.id] });
        }
        for (const event of events) {
          if (
            event.type === 'VIOLATION_STARTED' &&
            (event.event.source === 'SCREEN_IRRELEVANT' ||
              event.event.source === 'DISTRACTING_SITE')
          ) {
            episodes.set(event.event.id, {
              since: event.event.startedAt,
              source: event.event.source,
              category: accepted?.category ?? null,
            });
            setViolation(episodes.values().next().value ?? null);
          }
          if (event.type === 'VIOLATION_ENDED') {
            episodes.delete(event.id);
            setViolation(episodes.values().next().value ?? null);
          }
          if (event.type === 'ALERT' && live() && settings.alertTypes.includes('SOUND')) {
            latest.current.onAlert?.();
          }
        }
      }
      const generation = engine.screenGeneration;
      const binding = source.read(scope),
        targets = latest.current.targetDomains;
      void sink.deliver(
        events,
        accepted?.category,
        () => engine.screenGeneration === generation && live(),
        () =>
          live() &&
          binding.fallbackLease === source.read(scope).fallbackLease &&
          targets === latest.current.targetDomains,
      );
    };
    const assertSample = (signal: AbortSignal) => {
      const { data, isError } = latest.current.quota;
      if (
        checksPaused() ||
        !live() ||
        signal.aborted ||
        isError ||
        !data ||
        data.usedToday >= data.limit
      )
        throw new DOMException('Screen scope ended', 'AbortError');
    };
    const createDetector = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
      ? createSiglipDetector
      : reviewedBoundDetector();
    const host: ScreenHost = new ScreenHost({
      detector: createDetector?.(async (signal) => {
        if (host.state.inFlight || decidingTab || detectorProbe) return undefined;
        detectorProbe = true;
        try {
          assertSample(signal);
          // Site enforcement must not wait for a visual grab/encode to finish.
          return await share.capture(signal);
        } finally {
          detectorProbe = false;
        }
      }),
      engine,
      share: {
        ...share,
        capture: async (signal) => {
          assertSample(signal);
          return await share.capture(signal);
        },
      },
      lastDispatch: c.lease.dispatchGuard(owner, s.id),
      now,
      onOutput: output,
      onState: (next) => {
        setStatus(next);
        if (
          alive &&
          next.status === 'QUOTA_EXHAUSTED' &&
          latest.current.quota.data &&
          latest.current.quota.data.usedToday < latest.current.quota.data.limit
        )
          void q.invalidateQueries({ queryKey: ['screen-quota', owner] });
      },
      upload: async (image, at, signal) => {
        assertSample(signal);
        return await uploadScreen(s.id, scope.connection, image, at, signal);
      },
    });
    const update = () => {
      if (!alive) return;
      const { s: state, quota: remaining, consent: accepted } = latest.current;
      const binding = source.read(scope);
      const allowed =
        state.isHost && state.hostConnected && getAuthStore().getState().session?.userId === owner;
      const active =
        state.status === 'ACTIVE' &&
        state.currentPhase === 'FOCUS' &&
        state.runState !== 'PAUSED' &&
        allowed &&
        accepted === true &&
        verifiedConsent() &&
        !!binding.fallbackLease;
      if (settings !== state.monitoringConfig) {
        output(engine.setFocusActive(false, now()));
        settings = state.monitoringConfig;
        engine.configure({ ...settings, components: ['SCREEN'] }, null);
        focus = false;
      }
      if (focus !== active) {
        focus = active;
        output(
          engine.setFocusActive(
            active,
            now(),
            state.status !== 'ACTIVE'
              ? 'SESSION_ENDED'
              : state.currentPhase !== 'FOCUS'
                ? 'PHASE_ENDED'
                : 'SESSION_PAUSED',
          ),
        );
      }
      const signals = [
        state.tasks,
        state.currentTaskId,
        state.category,
        state.intendedActivity,
        latest.current.targetCatalog,
        settings,
        state.currentCycle,
        binding.fallbackLease,
      ];
      // CR-0024: no tab signals exist; tab eligibility is permanently off.
      output(engine.setTabEligible(false, now()));
      if (signals.some((v, i) => previous[i] !== v)) {
        revision++;
        previous = signals;
      }
      const gate: ScreenHostGate = {
        host: allowed,
        focus: active && !checksPaused(),
        consent:
          accepted !== false && q.getQueryData<UserPreferences>(prefsKey)?.screenConsentAt !== null,
        boundReady: !!binding.fallbackLease,
        privacy: 'ELIGIBLE',
        contextKey: String(revision),
        screenHeartbeatSeconds: Math.min(settings.screenHeartbeatSeconds, SCREEN_HEARTBEAT_SECONDS),
        quota: remaining.isError
          ? 'UNAVAILABLE'
          : !remaining.data
            ? 'LOADING'
            : remaining.data.usedToday >= remaining.data.limit
              ? 'EXHAUSTED'
              : 'READY',
        ...(remaining.data ? { quotaPeriod: remaining.data.resetsAt } : {}),
      };
      host.update(gate);
    };
    refresh.current = update;
    acknowledge.current = () => {
      if (live()) output(engine.acknowledge(now()));
    };
    update();
    const timer = window.setInterval(() => {
      void host.tick();
      if (live()) output(engine.tick(now()));
    }, 1000);
    const off = source.subscribe(update);
    const offPause = c.lease.subscribe(update);
    const unsubPrefs = q.getQueryCache().subscribe((e) => {
      if (
        e.type === 'updated' &&
        e.query.queryKey.length === prefsKey.length &&
        prefsKey.every((v, i) => e.query.queryKey[i] === v)
      )
        update();
    });
    const unsub = listenTargetChange(() => {
      revision++;
      update();
    });
    const unlisten = listenScreenStop(() => {
      host.dispose();
    });
    document.addEventListener('visibilitychange', update);
    return () => {
      alive = false;
      decidingTab?.abort();
      acknowledge.current = () => undefined;
      refresh.current = () => undefined;
      window.clearInterval(timer);
      off();
      offPause();
      unsubPrefs();
      unsub();
      unlisten();
      document.removeEventListener('visibilitychange', update);
      output(engine.setFocusActive(false, now()));
      void sink.finish();
      host.dispose();
      setStatus(null);
      setViolation(null);
    };
  }, [s.id, c.share, c.owner, c.scope.connection, c.source, q]);
  useLayoutEffect(() => {
    refresh.current();
  }, [
    s,
    consent,
    quota.data,
    quota.isError,
    c.binding,
    targetDomains,
    targetCatalog,
    preparationPaused,
  ]);
  // Recover a quota latch at the server's reset instant, never a client-guessed midnight.
  useEffect(() => {
    if (!quota.data || quota.data.usedToday < quota.data.limit) return;
    const until = Date.parse(quota.data.resetsAt) - Date.now() - offset;
    const timer = window.setTimeout(() => void quota.refetch(), Math.max(1000, until));
    return () => window.clearTimeout(timer);
  }, [quota.data, offset, quota.refetch]);
  return {
    status,
    violation,
    error,
    quota: quota.data,
    refetchQuota: quota.refetch,
    acknowledge: () => acknowledge.current(),
  };
}
