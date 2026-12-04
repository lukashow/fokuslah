'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { PillButton, Surface } from '@/components/design';
import { rowClass } from '@/components/catalog/presentation';
import { SettingsSection } from '@/components/layout/settings-section';
import { api } from '@/lib/api-client';

const SUBSCRIPTION_ID_KEY = 'fokuslah.pushSubscriptionId';

async function serviceWorkerReady(timeoutMs = 4000): Promise<ServiceWorkerRegistration> {
  if (!(await navigator.serviceWorker.getRegistration('/')))
    throw new Error('Service worker is not registered');
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      window.setTimeout(() => reject(new Error('Service worker timed out')), timeoutMs),
    ),
  ]);
}

function decodeKey(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4))
    .replaceAll('-', '+')
    .replaceAll('_', '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function encodeKey(key: ArrayBuffer | null): string {
  if (!key) return '';
  const bytes = new Uint8Array(key);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** One permission row: status + Grant button, green "Permission granted" when done. */
type BrowserPermission = 'granted' | 'denied' | 'default' | 'prompt' | 'unsupported';

export function PermissionRow({
  icon,
  label,
  permission,
  busy,
  onGrant,
  requestLabel,
}: {
  icon: 'bell' | 'camera' | 'device-desktop';
  label: string;
  permission: BrowserPermission;
  busy: boolean;
  onGrant: () => void;
  requestLabel: string;
}) {
  const t = useTranslations('pwa');
  const granted = permission === 'granted';
  return (
    <div className={rowClass}>
      <span className="flex min-w-0 items-center gap-2 text-sm">
        <Icon name={icon} className="size-4 shrink-0 text-muted-foreground" />
        {label}
      </span>
      {granted ? (
        <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-green-600 dark:text-green-400">
          <Icon name="check" className="size-4" />
          {t('permissionGranted')}
        </span>
      ) : permission === 'denied' ? (
        <span className="shrink-0 text-sm text-red-600 dark:text-red-400">{t('permissionDenied')}</span>
      ) : (
        <PillButton
          size="sm"
          variant="outline"
          disabled={busy || permission === 'unsupported'}
          onClick={onGrant}
        >
          {requestLabel}
        </PillButton>
      )}
    </div>
  );
}

/** FR-NTF-03: browser permission, subscription sync; camera and screen prompts. */
export function PushSettings() {
  const t = useTranslations('pwa');
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<BrowserPermission>('default');
  const [cameraPermission, setCameraPermission] = useState<BrowserPermission>('default');
  const [screenPermission, setScreenPermission] = useState<BrowserPermission>('default');
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setSupported('serviceWorker' in navigator && 'PushManager' in window);
    if (typeof Notification !== 'undefined') setPermission(Notification.permission);
    // Track the browser-backed permissions via the Permissions API when available.
    if (navigator.permissions?.query) {
      for (const name of ['notifications', 'camera'] as const) {
        void navigator.permissions
          .query({ name })
          .then((status) => {
            const state = status.state as BrowserPermission;
            if (name === 'notifications') setPermission(state);
            else setCameraPermission(state);
            status.onchange = () => {
              if (name === 'notifications') setPermission(status.state as BrowserPermission);
              else setCameraPermission(status.state as BrowserPermission);
            };
          })
          .catch(() => {});
      }
    }
    // Screen capture permission is not exposed by the Permissions API in any
    // stable browser, so surface it only when the browser supports capture.
    if (!navigator.mediaDevices?.getDisplayMedia) setScreenPermission('unsupported');
    if (!('serviceWorker' in navigator)) return;
    void navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setEnabled(Boolean(subscription)))
      .catch(() => {});
  }, []);

  const enable = async () => {
    setBusy(true);
    setError(false);
    try {
      const granted = await Notification.requestPermission();
      setPermission(granted);
      if (granted !== 'granted') return;
      const { data, error: keyError } = await api.GET('/push-subscriptions/vapid-public-key');
      if (keyError || !data) throw new Error('No VAPID key');
      const registration = await serviceWorkerReady();
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeKey(data.key),
        }));
      const { data: created, error: createError } = await api.POST('/push-subscriptions', {
        body: {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: encodeKey(subscription.getKey('p256dh')),
            auth: encodeKey(subscription.getKey('auth')),
          },
        },
      });
      if (createError || !created) throw new Error('Could not save subscription');
      localStorage.setItem(SUBSCRIPTION_ID_KEY, created.id);
      setEnabled(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const grantCamera = async () => {
    setBusy(true);
    try {
      // Only the browser permission prompt: the stream is stopped immediately
      // (PRV-01 — camera frames never leave the device).
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      setCameraPermission('granted');
    } catch {
      setCameraPermission(
        ((await navigator.permissions
          ?.query({ name: 'camera' })
          .then((status) => status.state)
          .catch(() => 'denied')) ?? 'denied') as BrowserPermission,
      );
    } finally {
      setBusy(false);
    }
  };

  const grantScreen = async () => {
    setBusy(true);
    try {
      // One capture round-trip purely to obtain the browser permission: the
      // stream is stopped right away (PRV — screen frames are never stored,
      // logged, or sent anywhere from this surface).
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      setScreenPermission('granted');
    } catch {
      // NotSupportedError-type failures mean the browser cannot share at all;
      // a user cancel (NotAllowedError) keeps the row actionable.
      setScreenPermission('default');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSection title={t('browserPermissions')} description={t('browserPermissionsBody')}>
      <Surface className="flex flex-col gap-4" data-testid="pwa-settings">
        <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
          {t('browserPermissions')}
        </h2>
        <div className="grid content-start gap-3">
          <PermissionRow
            icon="bell"
            label={t('pushTitle')}
            permission={supported ? permission : 'unsupported'}
            busy={busy}
            onGrant={() => void enable()}
            requestLabel={t('enable')}
          />
          <PermissionRow
            icon="camera"
            label={t('cameraPermission')}
            permission={cameraPermission}
            busy={busy}
            onGrant={() => void grantCamera()}
            requestLabel={t('grantPermission')}
          />
          <PermissionRow
            icon="device-desktop"
            label={t('screenPermission')}
            permission={screenPermission}
            busy={busy}
            onGrant={() => void grantScreen()}
            requestLabel={t('grantPermission')}
          />
          {error ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t('error')}
            </p>
          ) : null}
          {enabled ? <p className="text-xs text-muted-foreground">{t('enabled')}</p> : null}
        </div>
      </Surface>
    </SettingsSection>
  );
}
