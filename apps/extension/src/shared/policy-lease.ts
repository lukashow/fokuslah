import { EnforcementStateSchema, type EnforcementState } from '@fokuslah/schemas';
import type { Area } from './api';

/**
 * Normalizes the Android sub-object before strict schema validation so the browser extension
 * accepts both legacy pre-blocklist payloads and future Android-only field additions.
 */
export function parseExtensionEnforcementState(raw: unknown): EnforcementState | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const androidRaw =
    record.android && typeof record.android === 'object'
      ? (record.android as Record<string, unknown>)
      : null;
  if (!androidRaw) return null;
  const normalized = {
    ...record,
    android: {
      active: Boolean(androidRaw.active),
      blockedPackages: Array.isArray(androidRaw.blockedPackages)
        ? androidRaw.blockedPackages.filter((pkg): pkg is string => typeof pkg === 'string')
        : [],
      suppressNotifications: Boolean(androidRaw.suppressNotifications),
      notificationSuppressionMode:
        androidRaw.notificationSuppressionMode === 'ALL_NON_EXEMPT'
          ? 'ALL_NON_EXEMPT'
          : 'BLOCKED_APPS',
    },
  };
  const parsed = EnforcementStateSchema.safeParse(normalized);
  return parsed.success ? parsed.data : null;
}

const key = 'fokuslah.enforcement.lease';
interface Lease {
  owner: string;
  deviceId: string;
  state: EnforcementState;
}

/** Serialize DNR changes separately from the network: even hung requests cannot hold a lock past its lease. */
export function createPolicyLease(
  storage: Area,
  reconcile: (state: EnforcementState | null) => Promise<void>,
  now: () => number,
) {
  let lease: Lease | null = null;
  let cleanupPending = false;
  let tail = Promise.resolve();
  let watermark = -1;
  function enqueue<T>(job: () => Promise<T>): Promise<T> {
    const result = tail.then(job);
    tail = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  const valid = (state: EnforcementState) => Date.parse(state.validUntil) > now();
  async function drop() {
    lease = null;
    cleanupPending = true;
    try {
      await reconcile(null);
    } finally {
      await storage.remove(key);
    }
    cleanupPending = false;
  }
  return {
    current: () => (lease && valid(lease.state) ? lease : null),
    clear: () =>
      enqueue(async () => {
        watermark = -1;
        await drop();
      }),
    expire: () =>
      enqueue(async () => {
        if (cleanupPending || (lease && !valid(lease.state))) await drop();
      }),
    restore: (owner: string | null) =>
      enqueue(async () => {
        const saved = (await storage.get(key))[key];
        if (
          owner &&
          saved &&
          typeof saved === 'object' &&
          'owner' in saved &&
          saved.owner === owner &&
          'deviceId' in saved &&
          typeof saved.deviceId === 'string' &&
          'state' in saved
        ) {
          const parsed = parseExtensionEnforcementState(saved.state);
          if (parsed && valid(parsed)) {
            await reconcile(parsed);
            cleanupPending = false;
            lease = { owner, deviceId: saved.deviceId, state: parsed };
            watermark = parsed.version;
            return;
          }
        }
        await drop();
      }),
    apply: (owner: string, deviceId: string, state: EnforcementState) =>
      enqueue(async () => {
        if (state.version <= watermark) return false;
        if (!valid(state)) {
          await drop();
          watermark = state.version;
          return false;
        }
        try {
          await reconcile(state);
          const next = { owner, deviceId, state };
          await storage.set({ [key]: next });
          cleanupPending = false;
          watermark = state.version;
          lease = next;
          return true;
        } catch (error) {
          await drop();
          throw error;
        }
      }),
  };
}
