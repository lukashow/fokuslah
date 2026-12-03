import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { ENFORCEMENT_ACK_TIMEOUT_SECONDS, MOBILE_PRESENCE_TIMEOUT_SECONDS } from '@fokuslah/shared';
import { ViolationEngine } from '@/features/attention-monitoring/engine/violation-engine';
import {
  applyDeviceAckStatus,
  applyDevicePresence,
  createMobilePresenceSnapshot,
  evaluateMobileLockdown,
} from './mobile-presence';

const deviceId = '6145ac7d-bcc9-4d85-bfd5-f83fe1d08a86';

describe('AC-ENF-10 & AC-ENF-12 mobile presence and lockdown warning state', () => {
  it('AC-ENF-10: raises lockdown warning when Android ack is missing for 10 s or explicitly applied=false', () => {
    let snap = createMobilePresenceSnapshot([{ id: deviceId, online: true }], 0);
    expect(evaluateMobileLockdown(snap, 9_999).showLockdownWarning).toBe(false);
    expect(
      evaluateMobileLockdown(snap, ENFORCEMENT_ACK_TIMEOUT_SECONDS * 1000).showLockdownWarning,
    ).toBe(true);

    // Explicit failure from server 10 s watchdog shows warning immediately.
    snap = applyDeviceAckStatus(
      snap,
      { deviceId, version: 100, applied: false, at: '2026-12-03T10:00:10Z' },
      5_000,
    );
    expect(evaluateMobileLockdown(snap, 5_000).showLockdownWarning).toBe(true);

    // Ack clears warning.
    snap = applyDeviceAckStatus(
      snap,
      { deviceId, version: 100, applied: true, at: '2026-12-03T10:00:12Z' },
      12_000,
    );
    expect(evaluateMobileLockdown(snap, 12_000)).toEqual({
      androidPresent: true,
      lockdownAcked: true,
      showLockdownWarning: false,
      unackedDeviceIds: [],
    });
  });

  it('ignores non-Android (browser extension) device acks and clears acked across offline/reconnect', () => {
    const extensionDeviceId = '9995ac7d-bcc9-4d85-bfd5-f83fe1d08a86';
    let snap = createMobilePresenceSnapshot([{ id: deviceId, online: false }], 0);

    // Browser extension acking applied=true must NOT fake Android presence.
    snap = applyDeviceAckStatus(
      snap,
      { deviceId: extensionDeviceId, version: 5, applied: true, at: '2026-12-03T10:00:01Z' },
      1_000,
    );
    expect(evaluateMobileLockdown(snap, 1_000).androidPresent).toBe(false);
    expect(Object.keys(snap.devices)).toEqual([deviceId]);

    // Ack Android device, then browser extension fails → must NOT trigger Android warning.
    snap = applyDeviceAckStatus(
      snap,
      { deviceId, version: 5, applied: true, at: '2026-12-03T10:00:02Z' },
      2_000,
    );
    snap = applyDeviceAckStatus(
      snap,
      { deviceId: extensionDeviceId, version: 6, applied: false, at: '2026-12-03T10:00:03Z' },
      3_000,
    );
    expect(evaluateMobileLockdown(snap, 3_000).showLockdownWarning).toBe(false);

    // Going offline and reconnecting without a fresh ack must require re-ack.
    snap = applyDevicePresence(
      snap,
      { deviceId, online: false, lastSeenAt: '2026-12-03T10:00:10Z' },
      10_000,
    );
    snap = applyDevicePresence(
      snap,
      { deviceId, online: true, lastSeenAt: '2026-12-03T10:00:15Z' },
      15_000,
    );
    expect(evaluateMobileLockdown(snap, 15_000).lockdownAcked).toBe(false);
  });

  it('AC-ENF-12: offline or unacked Android device raises MOBILE_DISCONNECTED after 60 s and recovers when present and acked', () => {
    let id = 0;
    let now = 0;
    const engine = new ViolationEngine({
      now: () => now,
      nextId: () => `v-${++id}`,
      isTargetDomain: () => false,
      enforcementEnabled: true,
    });
    engine.configure(
      {
        ...DEFAULT_PREFERENCES.monitoringDefaults,
        components: ['MOBILE_PRESENCE'],
        handSource: 'PHONE_CAMERA',
      },
      null,
    );
    engine.setFocusActive(true);
    const tick = (t: number) => {
      now = t;
      return engine.tick();
    };

    let snap = createMobilePresenceSnapshot([{ id: deviceId, online: true }], 0);
    snap = applyDeviceAckStatus(
      snap,
      { deviceId, version: 1, applied: true, at: '2026-12-03T10:00:00Z' },
      0,
    );
    const ok = evaluateMobileLockdown(snap, 0);
    engine.pushPresence({
      t: 0,
      androidPresent: ok.androidPresent,
      lockdownAcked: ok.lockdownAcked,
    });
    expect(tick(30_000)).toEqual([]);

    // Phone goes offline at t = 30 s.
    snap = applyDevicePresence(
      snap,
      { deviceId, online: false, lastSeenAt: '2026-12-03T10:00:30Z' },
      30_000,
    );
    const down = evaluateMobileLockdown(snap, 30_000);
    engine.pushPresence({
      t: 30_000,
      androidPresent: down.androidPresent,
      lockdownAcked: down.lockdownAcked,
    });
    const timeoutMs = MOBILE_PRESENCE_TIMEOUT_SECONDS * 1000;
    expect(tick(30_000 + timeoutMs - 1)).toEqual([]);
    const raised = tick(30_000 + timeoutMs);
    expect(
      raised.some(
        (e) => e.type === 'VIOLATION_STARTED' && e.event.source === 'MOBILE_DISCONNECTED',
      ),
    ).toBe(true);

    // Phone comes back online AND re-acks → recovers after RECOVERY_STABLE_SECONDS (2 s).
    const returnAt = 30_000 + timeoutMs + 5_000;
    snap = applyDevicePresence(
      snap,
      { deviceId, online: true, lastSeenAt: '2026-12-03T10:01:35Z' },
      returnAt,
    );
    snap = applyDeviceAckStatus(
      snap,
      { deviceId, version: 1, applied: true, at: '2026-12-03T10:01:35Z' },
      returnAt,
    );
    const back = evaluateMobileLockdown(snap, returnAt);
    engine.pushPresence({
      t: returnAt,
      androidPresent: back.androidPresent,
      lockdownAcked: back.lockdownAcked,
    });
    expect(tick(returnAt + 1_999)).toEqual([]);
    const recovered = tick(returnAt + 2_000);
    expect(recovered.some((e) => e.type === 'VIOLATION_ENDED' && e.endReason === 'RECOVERED')).toBe(
      true,
    );
  });
});
