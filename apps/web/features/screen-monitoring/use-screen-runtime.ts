'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { FocusSessionState, UserPreferences } from '@fokuslah/schemas';
import { normalizeRegistrableDomain, SCREEN_HEARTBEAT_SECONDS } from '@fokuslah/shared';
import { ViolationEngine } from '@/features/attention-monitoring/engine/violation-engine';
import { focusSessionKeys } from '@/features/focus-sessions/keys';
import { getAuthStore } from '@/stores/auth';
import { useScreenQuota, uploadScreen, screenPrefsKey } from './api/screen-checks';
import { ScreenEvents } from './api/screen-events';
import { ScreenHost, type ScreenHostState, type ScreenHostGate } from './capture';
import type { useShareControl } from './use-share-control';
import { listenEnrichmentStop, listenScreenStop, listenTargetChange } from './screen-consent';
import { reviewedBoundDetector } from './capture/model-free-detector';
import { createSiglipDetector } from './capture/siglip-detector';
import { ScreenChime } from './screen-chime';
type Control = ReturnType<typeof useShareControl>;

/** Called only by the active SCREEN host; there is no observer scheduler. */
export function useScreenRuntime(
  s: FocusSessionState,
  c: Control,
  consent: boolean | undefined,
  offset: number,
  sound: UserPreferences['notificationSettings'] | undefined,
  targetDomains?: ReadonlySet<string>,
  targetCatalog?: readonly unknown[],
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
  const latest = useRef({ s, c, consent, offset, quota, sound, targetDomains, targetCatalog });
  latest.current = { s, c, consent, offset, quota, sound, targetDomains, targetCatalog };
  const acknowledge = useRef<() => void>(() => undefined);
  const refresh = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    const { share, owner, scope, source } = c;
    // Until a calibrated projection bundle ships, browser-only mode has no sampler,
    // tab subscription, enrichment channel, heartbeat or upload path.
    if (s.monitoringConfig.browserOnlyConsentVersion || !share || !owner || !scope.connection)
      return;
    const chime = new ScreenChime();
    let alive = true,
      focus = false,
      settings = s.monitoringConfig,
      revision = 0;
    let previous: readonly unknown[] = [];
    const now = () => Date.now() + latest.current.offset;
    let detectorProbe = false;
    let tabWitness = false,
      decidingTab: AbortController | undefined;
    const engine = new ViolationEngine({
      now,
      nextId: () => crypto.randomUUID(),
      isTargetDomain: (domain) => latest.current.targetDomains?.has(domain) === true,
      mayDecideTab: () => tabWitness,
    });
    const episodes = new Map<string, NonNullable<typeof violation>>();
    let domainEpoch: number | undefined, domains: ReadonlySet<string> | undefined;
    let installation: string | undefined;
    let lastObservedTab = -Infinity;
    let deniedGeneration: number | undefined, retryPrivacy: number | undefined;
    engine.configure({ ...settings, components: ['SCREEN'] }, null);
    const prefsKey = screenPrefsKey(owner);
    let revokedGrant: string | undefined;
    let proof:
      | {
          generation: number;
          used: boolean;
          uploading: boolean;
          read: (id: string) => Promise<string | null>;
          close: () => void;
        }
      | undefined;
    const discardProof = () => {
      proof?.close();
      proof = undefined;
    };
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
      source.read(scope).privacy === 'ELIGIBLE' &&
      deniedGeneration !== source.read(scope).generation &&
      latest.current.c.ready() &&
      getAuthStore().getState().session?.userId === owner;
    const checksPaused = () => c.lease.checksPaused(owner, s.id);
    const enriched = () => {
      const grant = q.getQueryData<UserPreferences>(prefsKey)?.browserEnrichmentConsentAt;
      return !!grant && String(grant) !== revokedGrant && !checksPaused() && live();
    };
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
            if (!episodes.size) chime.stop();
          }
          if (event.type === 'ALERT' && live() && settings.alertTypes.includes('SOUND')) {
            const pref = latest.current.sound;
            if (pref) void chime.play(pref.soundId, pref.volume);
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
          binding.bindingId === source.read(scope).bindingId &&
          binding.generation === source.read(scope).generation &&
          targets === latest.current.targetDomains,
      );
    };
    const suppress = (gen: number) => {
      deniedGeneration = gen;
      window.clearTimeout(retryPrivacy);
      retryPrivacy = window.setTimeout(
        () => {
          deniedGeneration = undefined;
          update();
        },
        1000 * (settings.screenHeartbeatSeconds ?? SCREEN_HEARTBEAT_SECONDS),
      );
      update();
    };
    const assertSample = (signal: AbortSignal, generation: number) => {
      if (
        checksPaused() ||
        !live() ||
        signal.aborted ||
        generation !== source.read(scope).generation
      )
        throw new DOMException('Screen scope ended', 'AbortError');
    };
    const verifySample = async (signal: AbortSignal) => {
      if (checksPaused() || !live() || signal.aborted)
        throw new DOMException('Screen scope ended', 'AbortError');
      const gen = source.read(scope).generation;
      const fresh = await source.confirmSample?.(scope, gen, signal);
      assertSample(signal, gen);
      if (fresh !== true) {
        // Abort the scope before returning: an unavailable privacy witness is not a
        // provider failure, missed user recovery, or a reason to charge quota.
        suppress(gen);
        throw new DOMException('Screen privacy unverified', 'AbortError');
      }
      return gen;
    };
    const createDetector = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
      ? createSiglipDetector
      : reviewedBoundDetector();
    const host: ScreenHost = new ScreenHost({
      detector: createDetector?.(async (signal) => {
        if (host.state.inFlight || decidingTab || detectorProbe) return undefined;
        detectorProbe = true;
        let gen: number;
        try {
          gen = await verifySample(signal);
        } finally {
          // Site enforcement must not wait for a visual grab/encode to finish.
          detectorProbe = false;
        }
        assertSample(signal, gen);
        const frame = await share.capture(signal);
        assertSample(signal, gen);
        return frame;
      }),
      engine,
      share: {
        ...share,
        capture: async (signal) => {
          assertSample(signal, await verifySample(signal));
          discardProof();
          if (share.prepareProof && enriched()) {
            const sample = new AbortController();
            const cancel = () => sample.abort();
            signal.addEventListener('abort', cancel, { once: true });
            const close = () => {
              cancel();
              signal.removeEventListener('abort', cancel);
            };
            const read = share.prepareProof(sample.signal);
            if (read)
              proof = {
                read,
                close,
                used: false,
                uploading: false,
                generation: source.read(scope).generation,
              };
            else close();
          }
          try {
            return await share.capture(signal);
          } catch (error) {
            discardProof();
            throw error;
          }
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
        try {
          if (checksPaused() || !live() || signal.aborted) throw new Error('Screen scope ended');
          if (proof) proof.uploading = true;
          return await uploadScreen(s.id, scope.connection, image, at, signal);
        } finally {
          discardProof();
        }
      },
    });
    const update = () => {
      if (!alive) return;
      const { s: state, quota: remaining, consent: accepted } = latest.current;
      const binding = source.read(scope);
      if (proof && (!enriched() || proof.generation !== binding.generation)) discardProof();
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
        latest.current.targetCatalog,
        settings,
        state.currentCycle,
        binding.bindingId,
        binding.generation,
      ];
      // Unlike AI, eligible tab signals do not consume quota or require an available worker.
      // Invalidate rather than pretending the user navigated away on a technical/privacy gap.
      if (
        binding.bindingId !== installation ||
        binding.generation !== domainEpoch ||
        domains !== latest.current.targetDomains
      ) {
        output(engine.setTabEligible(false, now()));
        installation = binding.bindingId;
        lastObservedTab = -Infinity;
        domainEpoch = binding.generation;
        domains = latest.current.targetDomains;
      }
      output(engine.setTabEligible(active && !!domains && live(), now()));
      if (signals.some((v, i) => previous[i] !== v)) {
        revision++;
        previous = signals;
      }
      const gate: ScreenHostGate = {
        host: allowed,
        focus: active && !checksPaused(),
        consent:
          accepted !== false && q.getQueryData<UserPreferences>(prefsKey)?.screenConsentAt !== null,
        boundReady: binding.readiness === 'READY',
        privacy: deniedGeneration === binding.generation ? 'UNKNOWN' : binding.privacy,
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
    const witnessTab = async () => {
      const due = engine.pendingTabDecisionAt,
        before = source.read(scope),
        list = latest.current.targetDomains;
      if (decidingTab || detectorProbe || !live() || !list || due === undefined || now() < due)
        return;
      const check = new AbortController();
      decidingTab = check;
      try {
        const witness = lastObservedTab;
        const ok =
          Number.isFinite(witness) &&
          (await source.confirmSample?.(
            scope,
            before.generation,
            check.signal,
            new Date(witness).toISOString(),
          ));
        const after = source.read(scope);
        if (
          check.signal.aborted ||
          !live() ||
          lastObservedTab !== witness ||
          before.bindingId !== after.bindingId ||
          before.generation !== after.generation ||
          list !== latest.current.targetDomains ||
          engine.pendingTabDecisionAt !== due
        )
          return;
        if (ok !== true) {
          suppress(before.generation);
          return;
        }
        tabWitness = true;
        output(engine.tick(now()));
      } finally {
        tabWitness = false;
        decidingTab = undefined;
      }
    };
    const timer = window.setInterval(() => {
      void host.tick();
      if (live()) output(engine.tick(now()));
      void witnessTab();
    }, 1000);
    const off = source.subscribe(update);
    const offPause = c.lease.subscribe(update);
    const offProof = source.onSurfaceRequest?.(scope, async (requestId) => {
      const p = proof;
      if (
        !p ||
        !p.uploading ||
        p.used ||
        !enriched() ||
        p.generation !== source.read(scope).generation
      )
        return null;
      p.used = true;
      const value = await p.read(requestId);
      return proof === p && enriched() && p.generation === source.read(scope).generation
        ? value
        : null;
    });
    const noEnrichment = listenEnrichmentStop(() => {
      revokedGrant = String(
        q.getQueryData<UserPreferences>(prefsKey)?.browserEnrichmentConsentAt ?? '',
      );
      discardProof();
      revision++;
      update();
    });
    const offTabs = source.subscribeTab?.(scope, (signal) => {
      if (
        !live() ||
        !latest.current.targetDomains ||
        signal.generation !== source.read(scope).generation ||
        !Number.isFinite(signal.at) ||
        signal.at <= lastObservedTab ||
        signal.at > now() ||
        normalizeRegistrableDomain(signal.domain) !== signal.domain
      )
        return;
      lastObservedTab = signal.at;
      output(
        engine.pushTab({
          // Start grace at host acceptance, never backdate a late network packet into a violation.
          t: now(),
          domain: signal.domain,
          generation: engine.screenGeneration,
        }),
      );
    });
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
      chime.stop();
      refresh.current = () => undefined;
      window.clearInterval(timer);
      window.clearTimeout(retryPrivacy);
      off();
      offPause();
      offProof?.();
      noEnrichment();
      discardProof();
      offTabs?.();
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
  }, [s, consent, quota.data, c.binding, targetDomains, targetCatalog]);
  // Recover a quota latch at the server's reset instant, never a client-guessed midnight.
  useEffect(() => {
    if (!quota.data || quota.data.usedToday < quota.data.limit) return;
    const until = Date.parse(quota.data.resetsAt) - Date.now() - offset;
    const timer = window.setTimeout(() => void quota.refetch(), Math.max(1000, until));
    return () => window.clearTimeout(timer);
  }, [quota.data, offset, quota.refetch]);
  return { status, violation, error, quota: quota.data, acknowledge: () => acknowledge.current() };
}
