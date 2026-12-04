/**
 * Bridge between the shared `RealtimeGateway` and the devices module.
 * The gateway resolves it with `ModuleRef` at runtime so RealtimeModule never
 * imports the feature module (no module cycle, realtime.md §3).
 */
export interface RealtimeDevicePresenceHandler {
  /** Find the device bound to this auth session (undefined if none). */
  findDeviceByAuthSession(
    userId: string,
    authSessionId: string,
  ): Promise<{ id: string; userId: string } | undefined>;
  /** Mark a device as online and start the lastSeen heartbeat. */
  deviceConnected(userId: string, deviceId: string, socketId: string): Promise<void>;
  /** Release one authenticated socket; only the last one can take the device offline. */
  deviceDisconnected(userId: string, deviceId: string, socketId: string): Promise<void>;
}

export const REALTIME_DEVICE_PRESENCE_HANDLER = Symbol('REALTIME_DEVICE_PRESENCE_HANDLER');
