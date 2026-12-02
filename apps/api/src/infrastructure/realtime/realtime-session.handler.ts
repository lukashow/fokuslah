/**
 * Bridge between the shared `RealtimeGateway` and the focus-sessions module.
 * The gateway resolves it with `ModuleRef` at runtime so RealtimeModule never
 * imports the feature module (no module cycle, realtime.md §3).
 */
export interface RealtimeSessionHandler {
  /** Internal-only, after verified loss of the bound installation's last socket. */
  pauseForExtensionLoss(
    binding: { id?: string; userId: string; sessionId?: string; connectionId: string },
    serverLossAt: Date,
  ): Promise<void>;
  /** True only when this socket owns the active session's host binding. */
  registerHost(userId: string, connectionId: string, sessionId: string): Promise<boolean>;
  /** `session:heartbeat`: refresh host liveness (BR-SES-13). */
  heartbeat(userId: string, connectionId: string, sessionId: string): Promise<void>;
  /** Socket disconnect: clears the host binding so a reloaded tab can take over. */
  releaseHost(userId: string, connectionId: string): Promise<void>;
}

export const REALTIME_SESSION_HANDLER = Symbol('REALTIME_SESSION_HANDLER');
