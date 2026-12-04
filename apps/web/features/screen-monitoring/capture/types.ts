import type { SensitiveScreenVeto } from './sensitive-screen-veto';
import type { ScreenCheckResult } from '@fokuslah/schemas';
import type { ViolationEngine } from '../../attention-monitoring/engine/violation-engine';
import type { EngineOutput } from '../../attention-monitoring/engine/types';

/** No identifiers from a tab, page, frame or prompt belong in this public state. */
export type ScreenHostState = {
  mode: 'HEARTBEAT_ONLY' | 'CHANGE_DRIVEN';
  status:
    | 'SUSPENDED'
    | 'SUPPRESSED'
    | 'ACTIVE'
    | 'DEGRADED'
    | 'QUOTA_LOADING'
    | 'QUOTA_UNAVAILABLE'
    | 'QUOTA_EXHAUSTED';
  inFlight: boolean;
  lastCheck?: Pick<ScreenCheckResult, 'checkedAt' | 'relevance' | 'category'>;
};
export type ScreenHostGate = {
  host: boolean;
  focus: boolean;
  consent: boolean;
  boundReady: boolean;
  privacy: 'ELIGIBLE' | 'EXCLUDED' | 'UNKNOWN';
  /** Opaque revision. Change on task, targets, config, tab, share or installation changes. */
  contextKey: string;
  quota: 'READY' | 'LOADING' | 'UNAVAILABLE' | 'EXHAUSTED';
  /** Validated monitoring snapshot; legacy sessions without this field use the shared default. */
  screenHeartbeatSeconds?: number;
  /** Authoritative status.resetsAt, not the client's guess at a user's midnight. */
  quotaPeriod?: string;
};
export type ScreenShare = {
  readonly surface: string | undefined;
  isLive(): boolean;
  capture(signal: AbortSignal): Promise<Blob>;
  prepareProof?(signal: AbortSignal): ((id: string) => Promise<string | null>) | undefined;
  stop(): void;
};
/** Each eligible generation owns one detector; abort purges its worker and any pending sample.
 * No frame, signature or embedding is returned to the scheduler.
 */
export type ChangeDetector = {
  watch(signal: AbortSignal, notify: (event: 'READY' | 'CHANGE' | 'UNAVAILABLE') => void): void;
};
/** Ephemeral server proof of the prompt inputs; never stored with verdict history. */
export type ScreenObservation = ScreenCheckResult & { evidenceRevision: string | null };
export type DispatchWindow = { at: number; inFlight?: symbol };
export class ScreenQuotaError extends Error {}
export type ScreenHostPorts = {
  engine: ViolationEngine;
  now: () => number;
  /** Kept by the session host, not the share: repicking cannot bypass single-flight or the gap. */
  lastDispatch?: DispatchWindow;
  share: ScreenShare;
  detector?: ChangeDetector;
  /** Omitted only for the legacy bound path; no bound permission is inferred from this policy. */
  visualPrivacy?: {
    mode: 'EXTENSION_BOUND' | 'BROWSER_ONLY';
    inspect?: SensitiveScreenVeto['inspect'];
  };
  upload: (image: Blob, capturedAt: string, signal: AbortSignal) => Promise<ScreenObservation>;
  onOutput: (events: EngineOutput[], accepted?: ScreenHostState['lastCheck']) => void;
  onState: (state: ScreenHostState) => void;
};
