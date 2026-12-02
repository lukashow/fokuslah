'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { PillButton, Surface } from '@/components/design';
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
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function encodeKey(key: ArrayBuffer | null): string {
  if (!key) return '';
  return btoa(String.fromCharCode(...new Uint8Array(key)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

/** FR-NTF-03 + PWA install: browser permission, subscription sync and install prompt. */
export function PushSettings() {
  const t = useTranslations('pwa');
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [install, setInstall] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setSupported('serviceWorker' in navigator && 'PushManager' in window);
    if (typeof Notification !== 'undefined') setPermission(Notification.permission);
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

  return (
    <Surface className="flex flex-col gap-4" data-testid="pwa-settings">
      <div>
        <h2 className="text-lg font-medium tracking-tight">{t('installTitle')}</h2>
        <p className="text-xs text-muted-foreground">{t('installBody')}</p>
      </div>
      {installed ? (
        <p className="text-sm text-muted-foreground">{t('installed')}</p>
      ) : install ? (
        <PillButton
          size="sm"
          className="w-fit"
          onClick={() => {
            void install.prompt();
            void install.userChoice.then(() => setInstall(null));
          }}
        >
          <Icon name="download" className="size-4" />
          {t('installAction')}
        </PillButton>
      ) : (
        <p className="text-sm text-muted-foreground">{t('installHint')}</p>
      )}

      <div className="border-t border-black/5 pt-4 dark:border-white/10">
        <h2 className="text-lg font-medium tracking-tight">{t('pushTitle')}</h2>
        <p className="text-xs text-muted-foreground">{t('pushBody')}</p>
      </div>
      {!supported ? (
        <p className="text-sm text-muted-foreground">{t('unsupported')}</p>
      ) : permission === 'denied' ? (
        <p className="text-sm text-red-600 dark:text-red-400">{t('permissionDenied')}</p>
      ) : (
        <PillButton
          size="sm"
          className="w-fit"
          data-testid="push-toggle"
          disabled={busy}
          onClick={() => void (enabled ? disable() : enable())}
        >
          <Icon name="bell" className="size-4" />
          {busy ? t('saving') : enabled ? t('disable') : t('enable')}
        </PillButton>
      )}
      {enabled ? <p className="text-xs text-muted-foreground">{t('enabled')}</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('error')}
        </p>
      ) : null}
    </Surface>
  );
}
