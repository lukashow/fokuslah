/**
 * Bridge between the shared `RealtimeGateway` and the devices module.
 * The gateway resolves it with `ModuleRef` at runtime so RealtimeModule never
 * imports the feature module (no module cycle, realtime.md §3).
 */
export interface RealtimeDevicePresenceHandler {
  /** Find the device bound to this auth session (undefined if none). */
  findDeviceByAuthSession(authSessionId: string): Promise<{ id: string; userId: string } | undefined>;
  /** Mark a device as online and start the lastSeen heartbeat. */
  deviceConnected(userId: string, deviceId: string): Promise<void>;
  /** Mark a device as offline and stop its heartbeat. */
  deviceDisconnected(userId: string, deviceId: string): Promise<void>;
}

export const REALTIME_DEVICE_PRESENCE_HANDLER = Symbol('REALTIME_DEVICE_PRESENCE_HANDLER');
