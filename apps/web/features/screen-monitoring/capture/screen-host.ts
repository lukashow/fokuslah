import { inspectUntil } from './sensitive-screen-veto';
import {
  SCREEN_HEARTBEAT_SECONDS,
  SCREEN_MAX_BYTES,
  SCREEN_MIN_DISPATCH_GAP_SECONDS,
} from '@fokuslah/shared';
import { ScreenCadence } from './cadence';
import {
  ScreenQuotaError,
  type DispatchWindow,
  type ScreenHostGate,
  type ScreenHostPorts,
  type ScreenHostState,
} from './types';

/** Live host boundary: the only route from a fresh local sample to the server and the engine. */
export class ScreenHost {
  private readonly cadence = new ScreenCadence();
  private gate?: ScreenHostGate;
  private scope?: AbortController;
  private generation?: number;
  private busy = false;
  private closed = false;
  private exhausted = false;
  private mode: ScreenHostState['mode'] = 'HEARTBEAT_ONLY';
  private detectorProgress = -Infinity;
  private degraded = false;
  private vetoed = false;
  private lastCheck?: ScreenHostState['lastCheck'];
  private failureSerial = 0;
  private serverRevision?: string;
  private readonly window: DispatchWindow;
  constructor(private readonly ports: ScreenHostPorts) {
    this.window = ports.lastDispatch ?? { at: -Infinity };
  }
  private status(): ScreenHostState['status'] {
    const g = this.gate;
    if (
      this.closed ||
      !g?.host ||
      !g.focus ||
      !g.consent ||
      !g.boundReady ||
      !this.ports.engine.hasActiveScreenFocus ||
      !this.ports.share.isLive()
    )
      return 'SUSPENDED';
    if (this.ports.visualPrivacy?.mode === 'BROWSER_ONLY' && !this.ports.visualPrivacy.inspect)
      return 'SUPPRESSED';
    if (g.privacy !== 'ELIGIBLE') return 'SUPPRESSED';
    if (g.quota === 'LOADING') return 'QUOTA_LOADING';
    if (g.quota === 'UNAVAILABLE') return 'QUOTA_UNAVAILABLE';
    if (this.exhausted || g.quota === 'EXHAUSTED') return 'QUOTA_EXHAUSTED';
    return this.degraded ? 'DEGRADED' : 'ACTIVE';
  }
  get state(): ScreenHostState {
    return {
      mode: this.mode,
      status: this.vetoed && this.eligible() ? 'SUPPRESSED' : this.status(),
      inFlight: !!this.scope && this.busy,
      ...(this.lastCheck ? { lastCheck: { ...this.lastCheck } } : {}),
    };
  }
  private publish(): void {
    if (!this.closed) this.ports.onState(this.state);
  }
  private eligible(): boolean {
    const status = this.status();
    return status === 'ACTIVE' || status === 'DEGRADED';
  }
  private current(scope: AbortController): boolean {
    return (
      this.scope === scope &&
      !scope.signal.aborted &&
      this.generation === this.ports.engine.screenGeneration &&
      this.eligible()
    );
  }
  private reset(): void {
    const scope = this.scope;
    this.scope = undefined;
    this.generation = undefined;
    scope?.abort();
    this.mode = 'HEARTBEAT_ONLY';
    this.detectorProgress = -Infinity;
    this.vetoed = false;
    this.cadence.reset();
    this.lastCheck = undefined;
    this.serverRevision = undefined;
    this.failureSerial = 0;
    this.degraded = false;
    if (scope) this.ports.onOutput(this.ports.engine.setScreenEligible(false, this.ports.now()));
  }
  update(gate: ScreenHostGate): void {
    if (this.closed) return;
    const previous = this.gate;
    this.gate = { ...gate };
    this.cadence.configure(gate.screenHeartbeatSeconds);
    if (
      gate.quotaPeriod &&
      gate.quotaPeriod !== previous?.quotaPeriod &&
      previous?.quotaPeriod &&
      gate.quota === 'READY'
    )
      this.exhausted = false;
    // Host loss, a remount or a stale consent cache only suspends sampling.
    // The screen lease owns the OS share and stops it on explicit revoke,
    // session end or navigation away.
    if (
      gate.contextKey !== previous?.contextKey ||
      gate.screenHeartbeatSeconds !== previous?.screenHeartbeatSeconds ||
      !this.eligible() ||
      (this.scope && this.generation !== this.ports.engine.screenGeneration)
    )
      this.reset();
    if (this.eligible() && !this.scope) {
      const scope = new AbortController();
      this.scope = scope;
      const output = this.ports.engine.setScreenEligible(true, this.ports.now());
      this.generation = this.ports.engine.screenGeneration;
      this.ports.onOutput(output);
      if (this.current(scope)) {
        try {
          this.ports.detector?.watch(scope.signal, (event) => {
            if (!this.current(scope)) return;
            this.detectorProgress = this.ports.now();
            if (event === 'CHANGE') {
              if (this.mode === 'CHANGE_DRIVEN') {
                this.cadence.change();
                void this.tick();
              }
            } else {
              this.mode = event === 'READY' ? 'CHANGE_DRIVEN' : 'HEARTBEAT_ONLY';
              if (event === 'UNAVAILABLE') this.cadence.unchanged();
              this.publish();
            }
          });
        } catch {
          this.mode = 'HEARTBEAT_ONLY';
          this.cadence.unchanged();
        }
      }
    }
    this.publish();
    void this.tick();
  }
  async tick(): Promise<void> {
    if (this.closed) return;
    if (!this.eligible()) {
      if (this.scope) {
        this.reset();
        this.publish();
      }
      return;
    }
    const scope = this.scope;
    const now = this.ports.now();
    if (
      this.mode === 'CHANGE_DRIVEN' &&
      this.cadence.detectorSilentSince(this.detectorProgress, now)
    ) {
      this.mode = 'HEARTBEAT_ONLY';
      this.cadence.unchanged();
      this.publish();
    }
    if (scope && !this.current(scope)) {
      this.reset();
      this.publish();
      return;
    }
    this.cadence.evidence(this.ports.engine.pendingScreenConfirmationAt, now);
    const gap = SCREEN_MIN_DISPATCH_GAP_SECONDS * 1000;
    if (
      !scope ||
      this.busy ||
      this.window.inFlight ||
      now < this.window.at + gap ||
      !this.cadence.take(now)
    )
      return;
    const slot = Symbol();
    this.window.inFlight = slot;
    this.busy = true;
    this.publish();
    const { engine, share, upload } = this.ports;
    const generation = engine.screenGeneration;
    try {
      if (!this.current(scope)) return;
      const image = await share.capture(scope.signal);
      if (!this.current(scope)) return;
      if (image.type !== 'image/jpeg' || image.size === 0 || image.size > SCREEN_MAX_BYTES)
        throw Error('Invalid local sample');
      const privacy = this.ports.visualPrivacy;
      if (privacy?.inspect) {
        // Inspect this very JPEG, never a previous detector probe or a second capture.
        const verdict = await inspectUntil(
          privacy.inspect,
          image,
          scope.signal,
          (this.gate?.screenHeartbeatSeconds ?? SCREEN_HEARTBEAT_SECONDS) * 1000,
        );
        if (!this.current(scope)) return;
        if (verdict !== 'CLEAR') {
          this.reset();
          this.vetoed = true;
          // Retry at normal cadence without generating an AI error, penalty or catch-up.
          this.cadence.failure(this.ports.now());
          if (this.gate) this.update(this.gate);
          return;
        }
        this.vetoed = false;
      }
      const capturedAt = this.ports.now();
      if (capturedAt < this.window.at + gap) return;
      this.window.at = capturedAt;
      this.cadence.dispatched(capturedAt);
      const result = await upload(image, new Date(capturedAt).toISOString(), scope.signal);
      if (!this.current(scope) || engine.screenGeneration !== generation) return;
      const t = Date.parse(result.checkedAt);
      if (
        !Number.isFinite(t) ||
        !result.id ||
        !Number.isFinite(result.confidence) ||
        result.confidence < 0 ||
        result.confidence > 1
      )
        return;
      // A quota response is authoritative even when its observation was already seen.
      if (result.quota.used >= result.quota.limit) this.exhausted = true;
      // A different browser may have edited prompt inputs between two otherwise valid calls.
      // Invalidate pending evidence as a technical stop, not a recovery. The next eligible
      // tick starts from a fresh baseline; no changed or unproven result can confirm.
      if (
        !result.evidenceRevision ||
        (this.serverRevision && this.serverRevision !== result.evidenceRevision)
      ) {
        this.reset();
        if (this.gate) this.update(this.gate);
        return;
      }
      this.serverRevision = result.evidenceRevision;
      if (!this.lastCheck || t > Date.parse(this.lastCheck.checkedAt)) {
        const before = engine.screenEvidenceRevision;
        const output = engine.pushScreen({
          generation,
          t,
          observationId: result.id,
          relevance: result.relevance,
          confidence: result.confidence,
        });
        if (engine.screenEvidenceRevision === before) return;
        this.cadence.evidence(engine.pendingScreenConfirmationAt, this.ports.now());
        this.lastCheck = {
          checkedAt: result.checkedAt,
          relevance: result.relevance,
          category: result.category,
        };
        this.degraded = false;
        this.ports.onOutput(output, { ...this.lastCheck });
      }
    } catch (error) {
      if (!this.current(scope) || engine.screenGeneration !== generation) return;
      if (error instanceof ScreenQuotaError) this.exhausted = true;
      else {
        const at = this.ports.now();
        this.cadence.failure(at);
        const output = engine.pushScreen({
          generation,
          t: at,
          observationId: 'local-failure:' + ++this.failureSerial,
          relevance: 'ERROR',
          confidence: 0,
        });
        if (
          output.some(
            (e) => e.type === 'STATUS' && e.component === 'SCREEN' && e.status === 'DEGRADED',
          )
        )
          this.degraded = true;
        this.ports.onOutput(output);
        this.cadence.evidence(engine.pendingScreenConfirmationAt, at);
      }
    } finally {
      if (this.window.inFlight === slot) delete this.window.inFlight;
      this.busy = false;
      if (this.scope === scope && !this.current(scope)) this.reset();
      this.publish();
    }
  }
  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.reset();
    this.gate = undefined;
  }
}
