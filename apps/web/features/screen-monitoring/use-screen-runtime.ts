'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { FocusSessionState, UserPreferences } from '@fokuslah/schemas';
import { ViolationEngine } from '@/features/attention-monitoring/engine/violation-engine';
import { focusSessionKeys } from '@/features/focus-sessions/keys';
import { getAuthStore } from '@/stores/auth';
import { useScreenQuota, uploadScreen, screenPrefsKey } from './api/screen-checks';
import { ScreenEvents } from './api/screen-events';
import { ScreenHost, type ScreenHostState, type ScreenHostGate } from './capture';
import type { useShareControl } from './use-share-control';
import { listenScreenStop, listenTargetChange } from './screen-consent';
import { ScreenChime } from './screen-chime';
import { sharePrivacy } from './browser-binding';
type Control = ReturnType<typeof useShareControl>;

/** Called only by the active SCREEN host; there is no observer scheduler. */
export function useScreenRuntime(
  s: FocusSessionState,
  c: Control,
  consent: boolean | undefined,
  offset: number,
  sound: UserPreferences['notificationSettings'] | undefined,
) {
  const quota = useScreenQuota(true),
    q = useQueryClient(),
    [status, setStatus] = useState<ScreenHostState | null>(null);
  const [violation, setViolation] = useState<{
      since: number;
      category: NonNullable<ScreenHostState['lastCheck']>['category'];
    } | null>(null),
    [error, setError] = useState(false);
  const latest = useRef({ s, c, consent, offset, quota, sound });
  latest.current = { s, c, consent, offset, quota, sound };
  const acknowledge = useRef<() => void>(() => undefined);
  const refresh = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    const { share, owner, scope, source } = c;
    if (!share || !owner || !scope.connection) return;
    const chime = new ScreenChime();
    let alive = true,
      focus = false,
      settings = s.monitoringConfig,
      revision = 0;
    let previous: readonly unknown[] = [];
    const now = () => Date.now() + latest.current.offset;
    const engine = new ViolationEngine({ now, nextId: () => crypto.randomUUID() });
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
      verifiedConsent() &&
      share.isLive() &&
      latest.current.s.isHost &&
      latest.current.s.hostConnected &&
      latest.current.s.status === 'ACTIVE' &&
      latest.current.s.currentPhase === 'FOCUS' &&
      latest.current.s.runState !== 'PAUSED' &&
      sharePrivacy(source.read(scope), c.lease.shareToken(owner, s.id, share)) === 'ELIGIBLE' &&
      latest.current.c.ready() &&
      getAuthStore().getState().session?.userId === owner;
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
        if (accepted) void q.invalidateQueries({ queryKey: ['screen-quota', owner] });
        for (const event of events) {
          if (event.type === 'VIOLATION_STARTED')
            setViolation({ since: event.event.startedAt, category: accepted?.category ?? null });
          if (event.type === 'VIOLATION_ENDED') {
            setViolation(null);
            chime.stop();
          }
          if (event.type === 'ALERT' && live() && settings.alertTypes.includes('SOUND')) {
            const pref = latest.current.sound;
            if (pref) void chime.play(pref.soundId, pref.volume);
          }
        }
      }
      const generation = engine.screenGeneration;
      void sink.deliver(
        events,
        accepted?.category,
        () => engine.screenGeneration === generation && live(),
      );
    };
    const host = new ScreenHost({
      engine,
      share: {
        ...share,
        capture: (signal) => {
          if (!live() || signal.aborted) throw new DOMException('Screen scope ended', 'AbortError');
          return share.capture(signal);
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
        if (!live() || signal.aborted) throw new Error('Screen scope ended');
        return uploadScreen(s.id, scope.connection, image, at, signal);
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
        binding.readiness === 'READY';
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
        settings,
        state.currentCycle,
        binding.generation,
      ];
      if (signals.some((v, i) => previous[i] !== v)) {
        revision++;
        previous = signals;
      }
      const gate: ScreenHostGate = {
        host: allowed,
        focus: active,
        consent:
          accepted !== false && q.getQueryData<UserPreferences>(prefsKey)?.screenConsentAt !== null,
        boundReady: binding.readiness === 'READY',
        privacy: sharePrivacy(binding, c.lease.shareToken(owner, s.id, share)),
        contextKey: String(revision),
        screenHeartbeatSeconds: settings.screenHeartbeatSeconds,
        quotaAvailable: !!remaining.data && remaining.data.usedToday < remaining.data.limit,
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
      acknowledge.current = () => undefined;
      chime.stop();
      refresh.current = () => undefined;
      window.clearInterval(timer);
      off();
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
  }, [s, consent, quota.data, c.binding]);
  // Recover a quota latch at the server's reset instant, never a client-guessed midnight.
  useEffect(() => {
    if (!quota.data || quota.data.usedToday < quota.data.limit) return;
    const until = Date.parse(quota.data.resetsAt) - Date.now() - offset;
    const timer = window.setTimeout(() => void quota.refetch(), Math.max(1000, until));
    return () => window.clearTimeout(timer);
  }, [quota.data, offset, quota.refetch]);
  return { status, violation, error, quota: quota.data, acknowledge: () => acknowledge.current() };
}
