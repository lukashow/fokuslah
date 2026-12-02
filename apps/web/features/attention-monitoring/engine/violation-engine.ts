import type { MonitoringComponent, ViolationEndReason } from '@fokuslah/shared';
import { EpisodeTracker, type EpisodeCondition } from './episodes';
import { HostInputs } from './host-inputs';
import { ScreenMonitor } from './screen';
import type {
  CameraCalibration,
  EngineOutput,
  MonitoringConfig,
  PresenceSignal,
  ScreenResult,
  SignalFrame,
  TabSignal,
} from './types';

type Ports = {
  now: () => number;
  nextId: () => string;
  /** Supplied by the host, after owner scoping and registrable-domain normalization. */
  isTargetDomain?: (domain: string) => boolean;
  mayDecideTab?: () => boolean;
  enforcementEnabled?: boolean;
};
type StopReason = Extract<ViolationEndReason, 'SESSION_PAUSED' | 'SESSION_ENDED' | 'PHASE_ENDED'>;

/** One instance per session host. No scheduled work: the controller owns I/O and calls tick. */
export class ViolationEngine {
  private readonly episodes: EpisodeTracker;
  private inputs?: HostInputs;
  private config?: MonitoringConfig;
  private readonly statuses = new Map<MonitoringComponent, string>();
  private active = false;
  private latest = -Infinity;
  private focusSince = -Infinity;
  private readonly sampleTimes = new Map<SignalFrame['source'] | 'PRESENCE', number>();
  private screenSince = Infinity;
  private screenEvidenceSince = Infinity;
  private handSince = -Infinity;
  private eligible = false;
  private generation = 0;
  private screen = new ScreenMonitor();
  private tabMatches = false;
  private lastTab = -Infinity;
  // A browser host can attest eligible tab evidence independently of an AI quota/worker.
  // Before the first explicit gate, pure SCREEN callers retain their common eligibility gate.
  private tabGate?: { eligible: boolean; since: number };

  constructor(private readonly ports: Ports) {
    this.episodes = new EpisodeTracker(ports.nextId);
  }

  configure(config: MonitoringConfig, calibration: CameraCalibration | null): EngineOutput[] {
    if (this.active) throw new Error('Stop the focus interval before configuring monitoring.');
    this.config = {
      ...config,
      components: [...config.components],
      alertTypes: [...config.alertTypes],
    };
    this.inputs = new HostInputs(this.config, calibration, this.ports.enforcementEnabled === true);
    return [];
  }

  get screenGeneration(): number {
    return this.generation;
  }
  /** Never sample if the configured engine has no active SCREEN focus interval. */
  get hasActiveScreenFocus(): boolean {
    return this.active && this.inputs?.enabled('SCREEN') === true;
  }
  get pendingScreenConfirmationAt(): number | undefined {
    return this.screen.pendingConfirmationAt;
  }
  get pendingTabDecisionAt(): number | undefined {
    return this.config
      ? this.episodes.decisionAt('DISTRACTING_SITE', this.config.violationGraceSeconds * 1000)
      : undefined;
  }
  get screenEvidenceRevision(): number {
    return this.screen.revision;
  }
  private resetScreen(): void {
    this.generation++;
    this.eligible = false;
    if (!this.tabGate) {
      this.tabMatches = false;
      this.lastTab = -Infinity;
    }
    this.screenSince = Infinity;
    this.screenEvidenceSince = Infinity;
    this.screen = new ScreenMonitor();
  }

  setFocusActive(
    active: boolean,
    t = this.ports.now(),
    reason: StopReason = 'SESSION_PAUSED',
  ): EngineOutput[] {
    if (
      !this.inputs ||
      !Number.isFinite(t) ||
      active === this.active ||
      t < (active ? this.latest : this.focusSince)
    )
      return [];
    this.active = active;
    this.latest = Math.max(t, this.latest);
    if (active) this.focusSince = t;
    this.tabGate = undefined;
    this.resetScreen();
    this.statuses.clear();
    this.sampleTimes.clear();
    this.inputs.reset();
    return active ? this.evaluate(t) : this.episodes.stop(t, reason);
  }

  /** Losing tab evidence is technical suspension, not evidence of a non-target domain. */
  setTabEligible(eligible: boolean, t = this.ports.now()): EngineOutput[] {
    if (
      !this.hasActiveScreenFocus ||
      !Number.isFinite(t) ||
      t < this.focusSince ||
      (this.tabGate && (t < this.tabGate.since || this.tabGate.eligible === eligible))
    )
      return [];
    this.tabGate = { eligible, since: t };
    this.tabMatches = false;
    this.lastTab = -Infinity;
    return this.evaluate(Math.max(t, this.latest), [], t);
  }

  /** The host supplies eligibility after consent, live share and bound tab/privacy checks.
   * On disconnect stop the entire focus interval; eligibility alone cannot resume it.
   */
  setScreenEligible(eligible: boolean, t = this.ports.now()): EngineOutput[] {
    if (
      !this.active ||
      !Number.isFinite(t) ||
      t < this.focusSince ||
      !this.inputs?.enabled('SCREEN') ||
      (eligible ? t < this.latest : t < this.screenSince) ||
      eligible === this.eligible
    )
      return [];
    this.resetScreen();
    this.eligible = eligible;
    this.screenSince = t;
    this.screenEvidenceSince = t;
    return this.evaluate(Math.max(this.latest, t), [], t);
  }

  setHandCalibration(usable: boolean, t = this.ports.now()): EngineOutput[] {
    if (!this.inputs || !Number.isFinite(t) || t < this.focusSince || (usable && t < this.latest))
      return [];
    this.sampleTimes.delete('PHONE_CAMERA');
    this.handSince = t;
    this.inputs.hand.setCalibration(usable);
    return this.active
      ? this.evaluate(Math.max(this.latest, t), [
          { source: 'HAND_IDLE', state: 'suspended', graceMs: 0, since: t },
        ])
      : [];
  }
  disconnectCompanion(t = this.ports.now()): EngineOutput[] {
    if (!this.inputs || !Number.isFinite(t) || t < this.focusSince) return [];
    this.inputs.hand.disconnect();
    this.sampleTimes.delete('PHONE_CAMERA');
    this.handSince = t;
    return this.active
      ? this.evaluate(
          Math.max(this.latest, t),
          (['HAND_IDLE', 'PHONE_IN_HAND'] as const).map((source) => ({
            source,
            state: 'suspended',
            graceMs: 0,
            since: t,
          })),
        )
      : [];
  }
  private ready(t: number): boolean {
    return this.active && Number.isFinite(t) && t >= this.latest;
  }

  pushSignal(frame: SignalFrame): EngineOutput[] {
    if (!this.acceptSample(frame.source, frame.t) || !this.inputs) return [];
    const expired = this.inputs.push(frame);
    return this.evaluate(Math.max(this.latest, frame.t), expired, undefined, {
      channel: frame.source,
      t: frame.t,
    });
  }

  private acceptSample(channel: SignalFrame['source'] | 'PRESENCE', t: number): boolean {
    if (
      !this.active ||
      !Number.isFinite(t) ||
      t < this.focusSince ||
      (channel === 'PHONE_CAMERA' && t < this.handSince) ||
      t <= (this.sampleTimes.get(channel) ?? -Infinity)
    )
      return false;
    this.sampleTimes.set(channel, t);
    return true;
  }

  pushPresence(signal: PresenceSignal): EngineOutput[] {
    if (!this.acceptSample('PRESENCE', signal.t)) return [];
    this.inputs?.pushPresence(signal);
    return this.evaluate(Math.max(this.latest, signal.t), [], undefined, {
      channel: 'PRESENCE',
      t: signal.t,
    });
  }

  pushTab(signal: TabSignal): EngineOutput[] {
    if (
      !(this.tabGate?.eligible ?? this.eligible) ||
      signal.generation !== this.generation ||
      !Number.isFinite(signal.t) ||
      signal.t < (this.tabGate?.since ?? this.screenSince) ||
      signal.t <= this.lastTab
    )
      return [];
    this.lastTab = signal.t;
    this.tabMatches = this.ports.isTargetDomain?.(signal.domain) ?? false;
    return this.evaluate(Math.max(this.latest, signal.t), [], undefined, {
      channel: 'TAB',
      t: signal.t,
    });
  }

  pushScreen(result: ScreenResult): EngineOutput[] {
    if (
      !this.eligible ||
      result.generation !== this.generation ||
      result.t < this.screenEvidenceSince ||
      !this.screen.push(result)
    )
      return [];
    // A fresh server result can arrive after a timer tick. Preserve checkedAt, not receipt time.
    return this.evaluate(Math.max(this.latest, result.t), [], result.t);
  }

  acknowledge(t = this.ports.now()): EngineOutput[] {
    if (!this.ready(t)) return [];
    this.latest = t;
    this.screenEvidenceSince = Math.max(this.screenEvidenceSince, t);
    this.screen.resetStreak();
    return this.episodes.acknowledge(t);
  }
  tick(t = this.ports.now()): EngineOutput[] {
    return this.ready(t) ? this.evaluate(t) : [];
  }

  private evaluate(
    t: number,
    expired: EpisodeCondition[] = [],
    checkedAt?: number,
    observed?: { channel: SignalFrame['source'] | 'PRESENCE' | 'TAB'; t: number },
  ): EngineOutput[] {
    if (!this.inputs || !this.config) return [];
    this.latest = t;
    const { conditions, statuses } = this.inputs.evaluate(t);
    if (this.inputs.enabled('SCREEN')) {
      const onset = this.screen.onset;
      conditions.push(
        {
          source: 'SCREEN_IRRELEVANT',
          state:
            !this.eligible || this.screen.degraded
              ? 'suspended'
              : onset === undefined
                ? 'clear'
                : 'active',
          graceMs: 0,
          recoveryMs: 0,
          ...(onset !== undefined
            ? { since: onset }
            : checkedAt !== undefined
              ? { since: checkedAt }
              : {}),
        },
        {
          source: 'DISTRACTING_SITE',
          mayDecide: this.ports.mayDecideTab?.() ?? true,
          state: !(this.tabGate?.eligible ?? this.eligible)
            ? 'suspended'
            : this.tabMatches
              ? 'active'
              : 'clear',
          graceMs: this.config.violationGraceSeconds * 1000,
          ...(!(this.tabGate?.eligible ?? this.eligible) && checkedAt !== undefined
            ? { since: checkedAt }
            : {}),
        },
      );
      statuses.push({
        type: 'STATUS',
        component: 'SCREEN',
        status: !this.eligible ? 'LOST' : this.screen.degraded ? 'DEGRADED' : 'OK',
      });
    }
    if (observed)
      for (const c of conditions) {
        const channel =
          c.source === 'MOBILE_DISCONNECTED'
            ? 'PRESENCE'
            : c.source === 'DISTRACTING_SITE'
              ? 'TAB'
              : c.source === 'PHONE_IN_HAND' || c.source === 'HAND_IDLE'
                ? 'PHONE_CAMERA'
                : c.source === 'SCREEN_IRRELEVANT'
                  ? 'SCREEN'
                  : 'WEBCAM';
        if (channel === observed.channel && c.since === undefined) c.since = observed.t;
      }
    const outputs = this.episodes.update(t, [...expired, ...conditions], {
      autoPause: this.config.autoPauseOnViolation,
      sound: this.config.alertTypes.includes('SOUND'),
      overlay: this.config.alertTypes.includes('OVERLAY'),
    });
    for (const s of statuses) {
      const key = s.status + ':' + (s.hint ?? '');
      if (this.statuses.get(s.component) !== key) {
        this.statuses.set(s.component, key);
        outputs.push(s);
      }
    }
    return outputs;
  }
}
