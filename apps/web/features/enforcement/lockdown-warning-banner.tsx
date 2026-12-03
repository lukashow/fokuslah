'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toDataURL } from 'qrcode';
import { z } from 'zod';
import { Icon } from '@fokuslah/ui';
import {
  EnforcementStateSchema,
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
  MobilePresenceWireSchema,
  type MobilePresenceSnapshot,
  type MobilePresenceWireEvent,
} from './mobile-presence';

const DeviceListWireSchema = z.array(
  z.object({
    id: z.string(),
    type: z.string(),
    revokedAt: z.string().nullable().optional(),
    online: z.boolean(),
  }),
);

type BufferedEvent =
  | { kind: 'presence'; event: MobilePresenceWireEvent; atMs: number }
  | { kind: 'ack'; event: EnforcementDeviceStatus; atMs: number };

/**
 * Host lockdown warning banner with manual ANDROID_LOCKDOWN code & client-side QR trigger
 * (BR-ENF-10, AC-ENF-10, FR-DEV-01, device-pairing.md §3/§8).
 * Hidden unless NEXT_PUBLIC_FEATURE_ENFORCEMENT is on and Android focus lock is active.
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
  const [androidLockActive, setAndroidLockActive] = useState(false);
  const [snapshot, setSnapshot] = useState<MobilePresenceSnapshot | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [codeResult, setCodeResult] = useState<PairingCodeResult | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(false);
  const [confirmedBanner, setConfirmedBanner] = useState(false);
  const earlyBufferRef = useRef<BufferedEvent[]>([]);
  const wasWarningRef = useRef(false);

  // Attach socket listeners immediately on mount so acks/presence arriving during initial
  // REST fetches are buffered and replayed rather than lost.
  useEffect(() => {
    if (!enabled || !isHost || !active || !socket) return;
    const onPresence = (payload: unknown) => {
      const parsed = MobilePresenceWireSchema.safeParse(payload);
      if (!parsed.success) return;
      const event = parsed.data;
      const atMs = Date.now();
      setSnapshot((prev) => {
        if (!prev) {
          earlyBufferRef.current.push({ kind: 'presence', event, atMs });
          return prev;
        }
        return applyDevicePresence(prev, event, atMs);
      });
    };
    const onAck = (event: EnforcementDeviceStatus) => {
      const atMs = Date.now();
      setSnapshot((prev) => {
        if (!prev) {
          earlyBufferRef.current.push({ kind: 'ack', event, atMs });
          return prev;
        }
        return applyDeviceAckStatus(prev, event, atMs);
      });
    };
    const onState = (raw: unknown) => {
      const parsed = EnforcementStateSchema.safeParse(raw);
      if (parsed.success) {
        setAndroidLockActive(Boolean(parsed.data.android.active && parsed.data.focusLock.active));
      }
    };
    const onClaimed = () => {
      setCodeResult(null);
      setQrDataUrl(null);
    };
    socket.on('device:presence', onPresence);
    socket.on('enforcement:device-status', onAck);
    socket.on('enforcement:state', onState);
    socket.on('pairing:claimed', onClaimed);
    return () => {
      socket.off('device:presence', onPresence);
      socket.off('enforcement:device-status', onAck);
      socket.off('enforcement:state', onState);
      socket.off('pairing:claimed', onClaimed);
    };
  }, [enabled, isHost, active, socket, sessionId]);

  useEffect(() => {
    if (!enabled || !isHost || !active) return;
    let cancelled = false;
    earlyBufferRef.current = [];
    void Promise.all([api.GET('/devices', {}), api.GET('/enforcement/state', {})]).then(
      ([devicesRes, stateRes]: [{ data?: unknown }, { data?: unknown }]) => {
        if (cancelled) return;
        const parsedState = EnforcementStateSchema.safeParse(stateRes.data);
        if (parsedState.success) {
          setAndroidLockActive(
            Boolean(parsedState.data.android.active && parsedState.data.focusLock.active),
          );
        }
        const parsedDevices = DeviceListWireSchema.safeParse(devicesRes.data);
        if (!parsedDevices.success) return;
        const androidDevices = parsedDevices.data
          .filter((d) => d.type === 'ANDROID' && !d.revokedAt)
          .map((d) => ({ id: d.id, online: d.online }));
        if (androidDevices.length === 0) {
          setSnapshot(null);
          return;
        }
        let next = createMobilePresenceSnapshot(androidDevices, Date.now());
        for (const buffered of earlyBufferRef.current) {
          next =
            buffered.kind === 'presence'
              ? applyDevicePresence(next, buffered.event, buffered.atMs)
              : applyDeviceAckStatus(next, buffered.event, buffered.atMs);
        }
        earlyBufferRef.current = [];
        setSnapshot(next);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, isHost, active, sessionId]);

  useEffect(() => {
    if (!enabled || !snapshot || !androidLockActive) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 2_000);
    return () => window.clearInterval(timer);
  }, [enabled, snapshot !== null, androidLockActive]);

  useEffect(() => {
    if (!codeResult?.url) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    void toDataURL(codeResult.url, { width: 192, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [codeResult?.url]);

  const status = snapshot ? evaluateMobileLockdown(snapshot, nowMs) : null;
  const showWarning = Boolean(
    enabled && isHost && active && androidLockActive && status?.showLockdownWarning,
  );
  const lockdownAcked = Boolean(status?.lockdownAcked);

  useEffect(() => {
    if (showWarning) {
      wasWarningRef.current = true;
      setConfirmedBanner(false);
    } else if (
      wasWarningRef.current &&
      enabled &&
      isHost &&
      active &&
      androidLockActive &&
      lockdownAcked
    ) {
      wasWarningRef.current = false;
      setCodeResult(null);
      setQrDataUrl(null);
      setConfirmedBanner(true);
    }
  }, [showWarning, lockdownAcked, enabled, isHost, active, androidLockActive]);

  useEffect(() => {
    if (!confirmedBanner) return;
    const timer = window.setTimeout(() => setConfirmedBanner(false), 5_000);
    return () => window.clearTimeout(timer);
  }, [confirmedBanner]);

  if (!enabled || !isHost || !active) return null;

  if (!showWarning) {
    if (!confirmedBanner) return null;
    return (
      <section
        role="status"
        data-testid="lockdown-confirmed-banner"
        className="flex items-center justify-between gap-3 rounded-tile border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-100"
      >
        <div className="flex items-center gap-2">
          <Icon name="circle-check" className="size-5 shrink-0 text-emerald-600" />
          <p className="font-medium">{t('confirmed')}</p>
        </div>
        <button
          type="button"
          aria-label={t('dismiss')}
          onClick={() => setConfirmedBanner(false)}
          className="rounded-control p-1 text-emerald-800 hover:bg-emerald-200/60 dark:text-emerald-200 dark:hover:bg-emerald-800/60"
        >
          <Icon name="x" className="size-4" />
        </button>
      </section>
    );
  }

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
        <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-white/80 p-3 dark:border-amber-800 dark:bg-black/20">
          <p className="text-xs font-medium">{t('codeLabel')}</p>
          <div className="flex flex-wrap items-center gap-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={t('qrAlt')}
                width={160}
                height={160}
                data-testid="lockdown-qr"
                className="size-40 rounded border border-amber-200 bg-white p-1"
              />
            ) : null}
            <div className="flex flex-col gap-1.5">
              <p
                className="font-mono text-lg font-bold tracking-widest"
                data-testid="lockdown-code"
              >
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
          </div>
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
