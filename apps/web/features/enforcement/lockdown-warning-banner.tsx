'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import {
  DeviceWithPresenceSchema,
  type EnforcementDeviceStatus,
  type PairingCodeResult,
} from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { isAndroidEnforcementEnabled } from '@/lib/env';
import { useRealtimeSocket } from '@/providers/realtime-provider';
import {
  applyDeviceAckStatus,
  applyDevicePresence,
  createMobilePresenceSnapshot,
  evaluateMobileLockdown,
  type MobilePresenceSnapshot,
  type MobilePresenceWireEvent,
} from './mobile-presence';

/**
 * Host lockdown warning banner with manual ANDROID_LOCKDOWN code/QR trigger
 * (BR-ENF-10, AC-ENF-10, device-pairing.md §8). Hidden unless NEXT_PUBLIC_FEATURE_ENFORCEMENT is on.
 */
export function LockdownWarningBanner({
  sessionId,
  isHost,
  active,
}: {
  sessionId: string;
  isHost: boolean;
  active: boolean;
}) {
  const enabled = isAndroidEnforcementEnabled();
  const t = useTranslations('blocking.lockdownWarning');
  const { socket } = useRealtimeSocket();
  const [snapshot, setSnapshot] = useState<MobilePresenceSnapshot | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [codeResult, setCodeResult] = useState<PairingCodeResult | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!enabled || !isHost || !active) return;
    let cancelled = false;
    void api.GET('/devices', {}).then((res: { data?: unknown }) => {
      if (cancelled) return;
      const parsed = DeviceWithPresenceSchema.array().safeParse(res.data);
      if (!parsed.success) return;
      const androidDevices = parsed.data
        .filter((d) => d.type === 'ANDROID' && !d.revokedAt)
        .map((d) => ({ id: d.id, online: d.online }));
      if (androidDevices.length > 0) {
        setSnapshot(createMobilePresenceSnapshot(androidDevices, Date.now()));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, isHost, active, sessionId]);

  useEffect(() => {
    if (!enabled || !socket || !snapshot) return;
    const onPresence = (event: MobilePresenceWireEvent) => {
      setSnapshot((prev) => (prev ? applyDevicePresence(prev, event, Date.now()) : prev));
    };
    const onAck = (event: EnforcementDeviceStatus) => {
      setSnapshot((prev) => (prev ? applyDeviceAckStatus(prev, event, Date.now()) : prev));
    };
    const onClaimed = () => {
      setCodeResult(null);
    };
    socket.on('device:presence', onPresence);
    socket.on('enforcement:device-status', onAck);
    socket.on('pairing:claimed', onClaimed);
    return () => {
      socket.off('device:presence', onPresence);
      socket.off('enforcement:device-status', onAck);
      socket.off('pairing:claimed', onClaimed);
    };
  }, [enabled, socket, snapshot !== null]);

  useEffect(() => {
    if (!enabled || !snapshot) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 2_000);
    return () => window.clearInterval(timer);
  }, [enabled, snapshot !== null]);

  if (!enabled || !isHost || !active || !snapshot) return null;

  const status = evaluateMobileLockdown(snapshot, nowMs);
  if (!status.showLockdownWarning) return null;

  const generateCode = async () => {
    if (creating) return;
    setCreating(true);
    setError(false);
    try {
      const res = await api.POST('/pairing-codes', {
        body: { purpose: 'ANDROID_LOCKDOWN', focusSessionId: sessionId },
      });
      if (res.error || !res.data) {
        setError(true);
        return;
      }
      setCodeResult(res.data);
    } catch {
      setError(true);
    } finally {
      setCreating(false);
    }
  };

  return (
    <section
      role="alert"
      data-testid="lockdown-warning-banner"
      className="flex flex-col gap-3 rounded-tile border border-amber-300 bg-amber-50/90 p-4 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100"
    >
      <div className="flex items-start gap-2">
        <Icon name="alert-triangle" className="mt-0.5 size-5 shrink-0 text-amber-600" />
        <div className="flex flex-1 flex-col gap-1">
          <p className="font-semibold">{t('title')}</p>
          <p className="text-xs opacity-90">{t('body')}</p>
        </div>
      </div>

      {codeResult ? (
        <div className="flex flex-col gap-1.5 rounded-lg border border-amber-200 bg-white/80 p-3 dark:border-amber-800 dark:bg-black/20">
          <p className="text-xs font-medium">{t('codeLabel')}</p>
          <p className="font-mono text-lg font-bold tracking-widest" data-testid="lockdown-code">
            {codeResult.code}
          </p>
          <p className="break-all font-mono text-xs opacity-80">{codeResult.url}</p>
          <button
            type="button"
            disabled={creating}
            onClick={() => void generateCode()}
            className="mt-1 self-start rounded-control border border-amber-400 px-3 py-1 text-xs font-medium"
          >
            {t('regenerate')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={creating}
          onClick={() => void generateCode()}
          className="self-start rounded-control bg-amber-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          {t('generate')}
        </button>
      )}

      {error ? <p className="text-xs text-red-600 dark:text-red-400">{t('error')}</p> : null}
    </section>
  );
}
