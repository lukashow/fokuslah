import type { EnforcementDeviceStatus } from '@fokuslah/schemas';
import { z } from 'zod';
import { ENFORCEMENT_ACK_TIMEOUT_SECONDS } from '@fokuslah/shared';

export interface MobilePresenceWireEvent {
  deviceId: string;
  online: boolean;
  lastSeenAt: string;
}

export const MobilePresenceWireSchema = z.object({
  deviceId: z.string(),
  online: z.boolean(),
  lastSeenAt: z.string(),
});

export interface MobileDeviceRecord {
  deviceId: string;
  online: boolean;
  acked: boolean;
  lastVersion: number;
  lastUpdatedAtMs: number;
}

export interface MobilePresenceSnapshot {
  devices: Record<string, MobileDeviceRecord>;
  sessionStartedAtMs: number;
}

export function createMobilePresenceSnapshot(
  androidDeviceIds: readonly { id: string; online: boolean }[],
  sessionStartedAtMs: number,
): MobilePresenceSnapshot {
  const devices: Record<string, MobileDeviceRecord> = {};
  for (const dev of androidDeviceIds) {
    devices[dev.id] = {
      deviceId: dev.id,
      online: dev.online,
      acked: false,
      lastVersion: 0,
      lastUpdatedAtMs: sessionStartedAtMs,
    };
  }
  return { devices, sessionStartedAtMs };
}

export function applyDevicePresence(
  snapshot: MobilePresenceSnapshot,
  event: MobilePresenceWireEvent,
  nowMs: number,
): MobilePresenceSnapshot {
  const existing = snapshot.devices[event.deviceId];
  if (!existing) return snapshot;
  return {
    ...snapshot,
    devices: {
      ...snapshot.devices,
      [event.deviceId]: {
        ...existing,
        online: event.online,
        acked: event.online ? existing.acked : false,
        lastUpdatedAtMs: nowMs,
      },
    },
  };
}

export function applyDeviceAckStatus(
  snapshot: MobilePresenceSnapshot,
  event: EnforcementDeviceStatus,
  nowMs: number,
): MobilePresenceSnapshot {
  const existing = snapshot.devices[event.deviceId];
  if (!existing) return snapshot;
  if (event.version < existing.lastVersion) return snapshot;
  return {
    ...snapshot,
    devices: {
      ...snapshot.devices,
      [event.deviceId]: {
        ...existing,
        online: event.applied ? true : existing.online,
        acked: event.applied,
        lastVersion: event.version,
        lastUpdatedAtMs: nowMs,
      },
    },
  };
}

/**
 * Computes host-side signals for:
 * - `ViolationEngine.pushPresence` (BR-MON-12 / AC-ENF-12)
 * - Host manual lockdown warning banner (BR-ENF-10 / AC-ENF-10)
 */
export function evaluateMobileLockdown(
  snapshot: MobilePresenceSnapshot,
  nowMs: number,
): {
  androidPresent: boolean;
  lockdownAcked: boolean;
  showLockdownWarning: boolean;
  unackedDeviceIds: string[];
} {
  const list = Object.values(snapshot.devices);
  if (list.length === 0) {
    return {
      androidPresent: false,
      lockdownAcked: false,
      showLockdownWarning: false,
      unackedDeviceIds: [],
    };
  }
  const androidPresent = list.some((d) => d.online);
  const lockdownAcked = list.every((d) => d.acked);
  const unackedDeviceIds = list.filter((d) => !d.acked).map((d) => d.deviceId);
  const timeoutElapsed =
    nowMs - snapshot.sessionStartedAtMs >= ENFORCEMENT_ACK_TIMEOUT_SECONDS * 1000;
  const explicitFailure = list.some((d) => !d.acked && d.lastVersion > 0);
  const showLockdownWarning = unackedDeviceIds.length > 0 && (explicitFailure || timeoutElapsed);
  return {
    androidPresent,
    lockdownAcked,
    showLockdownWarning,
    unackedDeviceIds,
  };
}
