'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { Badge, PillButton, Surface } from '@/components/design';
import { rowClass } from '@/components/catalog/presentation';
import { useBrowserInstallations } from '@/features/enforcement/blocking-api';
import { api } from '@/lib/api-client';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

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
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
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

function PermissionRow({
  icon,
  label,
  permission,
  busy,
  onGrant,
  requestLabel,
}: {
  icon: 'bell' | 'camera';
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

/** FR-NTF-03 + PWA install: browser permission, subscription sync and install prompt. */
export function PushSettings() {
  const t = useTranslations('pwa');
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<BrowserPermission>('default');
  const [cameraPermission, setCameraPermission] = useState<BrowserPermission>('default');
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [install, setInstall] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setSupported('serviceWorker' in navigator && 'PushManager' in window);
    if (typeof Notification !== 'undefined') setPermission(Notification.permission);
    // Track both permissions via the Permissions API when available.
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
    if (!('serviceWorker' in navigator)) return;
    void navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setEnabled(Boolean(subscription)))
      .catch(() => {});
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstall(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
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

  const disable = async () => {
    setBusy(true);
    setError(false);
    try {
      const registration = await serviceWorkerReady();
      const subscription = await registration.pushManager.getSubscription();
      const id = localStorage.getItem(SUBSCRIPTION_ID_KEY);
      await subscription?.unsubscribe();
      if (id) await api.DELETE('/push-subscriptions/{id}', { params: { path: { id } } });
      localStorage.removeItem(SUBSCRIPTION_ID_KEY);
      setEnabled(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  void disable;

  return (
    <Surface className="flex flex-col gap-4" data-testid="pwa-settings">
      <div>
        <h2 className="text-lg font-medium tracking-tight">{t('installTitle')}</h2>
        <p className="text-xs text-muted-foreground">{t('installBody')}</p>
      </div>

      <div className="grid content-start gap-3">
        <h3 className="text-sm font-semibold text-ink dark:text-white">{t('browserSettings')}</h3>
        <PermissionRow
          icon="bell"
          label={t('pushTitle')}
          permission={supported ? permission : 'unsupported'}
          busy={busy}
          onGrant={() => void (enabled ? enable() : enable())}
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
        {error ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t('error')}
          </p>
        ) : null}
        {enabled ? <p className="text-xs text-muted-foreground">{t('enabled')}</p> : null}
      </div>

      <div className="grid content-start gap-3 border-t border-black/5 pt-4 dark:border-white/10">
        <h3 className="text-sm font-semibold text-ink dark:text-white">{t('appIntegration')}</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-2 rounded-lg border border-black/5 bg-white/80 p-3 dark:border-white/10 dark:bg-white/5">
            <span className="flex items-center gap-2 text-sm font-medium">
              <Icon name="download" className="size-4 text-muted-foreground" />
              {t('browserApp')}
            </span>
            <p className="text-xs text-muted-foreground">{t('browserAppBody')}</p>
            {installed ? (
              <p className="text-xs text-green-600 dark:text-green-400">{t('installed')}</p>
            ) : install ? (
              <PillButton
                size="sm"
                className="w-fit"
                onClick={() => {
                  void install.prompt();
                  void install.userChoice.then(() => setInstall(null));
                }}
              >
                {t('installAction')}
              </PillButton>
            ) : (
              <p className="text-xs text-muted-foreground">{t('installHint')}</p>
            )}
          </div>
          <div className="flex flex-col gap-2 rounded-lg border border-black/5 bg-white/80 p-3 dark:border-white/10 dark:bg-white/5">
            <span className="flex items-center gap-2 text-sm font-medium">
              <Icon name="device-mobile" className="size-4 text-muted-foreground" />
              {t('androidApp')}
            </span>
            <p className="text-xs text-muted-foreground">{t('androidAppBody')}</p>
            <Badge variant="sage" className="w-fit">
              {t('comingSoon')}
            </Badge>
          </div>
          <div className="flex flex-col gap-2 rounded-lg border border-black/5 bg-white/80 p-3 dark:border-white/10 dark:bg-white/5">
            <span className="flex items-center gap-2 text-sm font-medium">
              <Icon name="puzzle" className="size-4 text-muted-foreground" />
              {t('extensionApp')}
            </span>
            <p className="text-xs text-muted-foreground">{t('extensionBody')}</p>
            <div className="flex flex-wrap gap-2">
              <PillButton size="sm" variant="outline" disabled>
                {t('chrome')}
              </PillButton>
              <PillButton size="sm" variant="outline" disabled>
                {t('firefox')}
              </PillButton>
            </div>
          </div>
        </div>
        <ExtensionStatus />
      </div>
    </Surface>
  );
}

/** Registration list for the browser extension, below the integration boxes. */
function ExtensionStatus() {
  const t = useTranslations('pwa'),
    devices = useBrowserInstallations();
  return (
    <div className="grid content-start gap-2">
      {devices.isPending ? null : devices.isError ? null : devices.data.length ? (
        <ul className="flex flex-wrap gap-2">
          {devices.data.map((device) => (
            <li
              key={device.id}
              className="flex items-center gap-2 rounded-lg bg-black/[0.03] px-3 py-1.5 text-xs dark:bg-white/5"
            >
              <span className="break-words">
                {device.name} · {t(device.platform === 'CHROME' ? 'chrome' : 'firefox')}
              </span>
              <Badge variant="sage">{t('registered')}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">{t('noInstallations')}</p>
      )}
    </div>
  );
}
