import type { CompanionCalibration, CompanionSignal } from '@fokuslah/schemas';

/**
 * Bridge between the shared `RealtimeGateway` and the devices module for camera
 * companion sockets (realtime.md §2–3). Resolved with `ModuleRef` like the session handler.
 */
export interface RealtimeCompanionHandler {
  /** Handshake: the companion's auth session must exist, be unrevoked and unexpired. */
  authorize(userId: string, companionId: string): Promise<{ sessionId: string | null } | null>;
  /** A companion socket connected or disconnected: tell its host (or unbound: the user's web sockets). */
  announce(userId: string, companionId: string, connected: boolean): Promise<void>;
  /** `session:host` accepted for this socket: bind waiting companions and re-announce them. */
  hostRegistered(userId: string, sessionId: string, connectionId: string): Promise<void>;
  /** `companion:signal`: relay to the session host only; false drops it. */
  relaySignal(userId: string, companionId: string, signal: CompanionSignal): Promise<boolean>;
  /** `companion:calibration`: unbound → the user's web sockets; bound → the session host. */
  relayCalibration(
    userId: string,
    companionId: string,
    calibration: CompanionCalibration,
  ): Promise<boolean>;
  /** Host → companion messages: the target must be the user's companion (and, bound, from its host). */
  canAddress(
    userId: string,
    connectionId: string,
    companionId: string,
    sessionId?: string,
  ): Promise<boolean>;
}

export const REALTIME_COMPANION_HANDLER = Symbol('REALTIME_COMPANION_HANDLER');
