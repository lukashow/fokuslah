'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '@fokuslah/ui';
import { PillButton, Surface, pillButtonClasses } from '@/components/design';
import { SettingsSection } from '@/components/layout/settings-section';
import { useDevicesQuery } from '@/features/devices';
import { ExtensionLoginTokenCard } from './extension-login-token-card';
import { LoggedInDevices } from './logged-in-devices';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallState = 'detected' | 'notDetected' | 'checking' | 'unavailable';
type Dialog = 'pwa' | 'android';

const displayMode = '(display-mode: standalone)';
const tileClass = 'flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3 text-left';
const interactiveTileClass =
  tileClass +
  ' cursor-pointer transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const editions = [
  { key: 'standard', path: '/downloads/android-latest?edition=standard' },
  { key: 'extended', path: '/downloads/android-latest' },
] as const;
const stores = [
  {
    key: 'chrome',
    platform: 'CHROME',
    href: 'https://chromewebstore.google.com/detail/icplnblgggnhmgelhidpmgpogaabbhdj',
  },
  {
    key: 'firefox',
    platform: 'FIREFOX',
    href: 'https://addons.mozilla.org/en-US/firefox/search/?q=fokuslah',
  },
] as const;

function subscribeStandalone(notify: () => void) {
  const query = window.matchMedia?.(displayMode);
  query?.addEventListener('change', notify);
  return () => query?.removeEventListener('change', notify);
}

function isStandalone() {
  return Boolean(
    window.matchMedia?.(displayMode).matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  );
}

function InstallIndicator({ state }: { state: InstallState }) {
  const t = useTranslations('pwa.installStatus');
  return (
    <span role="img" aria-label={t(state)} title={t(state)} className="inline-flex shrink-0">
      <Icon
        name={
          state === 'detected' ? 'circle-check' : state === 'notDetected' ? 'circle-x' : 'minus'
        }
        className={
          state === 'detected'
            ? 'size-4 text-green-600 dark:text-green-400'
            : 'size-4 text-muted-foreground'
        }
      />
    </span>
  );
}

function TileHeading({
  icon,
  children,
  state,
}: {
  icon: IconName;
  children: ReactNode;
  state?: InstallState;
}) {
  return (
    <span className="flex w-full items-center gap-2 text-sm font-medium">
      <Icon name={icon} className="size-4 shrink-0 text-muted-foreground" />
      <span className="flex-1">{children}</span>
      {state ? <InstallIndicator state={state} /> : null}
    </span>
  );
}

function InstallDialog({ kind, dismiss }: { kind: Dialog; dismiss: () => void }) {
  const t = useTranslations('pwa');
  const ref = useRef<HTMLDialogElement>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [qrFailed, setQrFailed] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (kind !== 'android') return;
    let active = true;
    void import('qrcode')
      .then(({ toDataURL }) =>
        Promise.all(
          editions.map(({ path }) =>
            toDataURL(new URL(path, window.location.origin).href, { width: 192, margin: 4 }),
          ),
        ),
      )
      .then((result) => {
        if (active) setCodes(result);
      })
      .catch(() => {
        if (active) setQrFailed(true);
      });
    return () => {
      active = false;
    };
  }, [kind]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="device-install-dialog-heading"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      className="m-auto w-[min(92vw,33rem)] rounded-card border border-border bg-background p-5 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <h2 id="device-install-dialog-heading" className="text-xl font-semibold">
        {t(kind === 'android' ? 'androidApp' : 'browserApp')}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {t(kind === 'android' ? 'androidScan' : 'installHint')}
      </p>
      {kind === 'android' && qrFailed ? (
        <p role="alert" className="mt-3 text-sm text-muted-foreground">
          {t('androidQrUnavailable')}
        </p>
      ) : null}
      {kind === 'android' ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {editions.map(({ key }, index) => (
            <div
              key={key}
              className="grid justify-items-center gap-2 rounded-lg border border-border p-3"
            >
              <h3 className="flex flex-wrap items-baseline justify-center gap-x-1 text-sm font-medium">
                {t('androidEditions.' + key)}
                {key === 'extended' ? (
                  <span className="text-xs font-normal text-muted-foreground">
                    {t('androidBlockingFeature')}
                  </span>
                ) : null}
              </h3>
              {codes[index] ? (
                <Image
                  src={codes[index]}
                  alt={t('androidQr', { edition: t(`androidEditions.${key}`) })}
                  width={192}
                  height={192}
                  unoptimized
                  className="h-auto max-w-full rounded bg-white"
                />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      <PillButton variant="outline" onClick={dismiss} className="mt-4">
        {t('closeInstallDialog')}
      </PillButton>
    </dialog>
  );
}

export function DeviceIntegrationSettings() {
  const t = useTranslations('pwa');
  const devices = useDevicesQuery();
  const [install, setInstall] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const standalone = useSyncExternalStore(subscribeStandalone, isStandalone, () => false);
  const pwaDetected = installed || standalone;

  useEffect(() => {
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

  async function installPwa() {
    if (pwaDetected) return;
    if (!install) {
      setDialog('pwa');
      return;
    }
    setInstall(null);
    try {
      await install.prompt();
      await install.userChoice;
    } catch {
      setDialog('pwa');
    }
  }

  const registered = (devices.data ?? []).filter((device) => device.revokedAt === null);
  function status(found: boolean): InstallState {
    if (found) return 'detected';
    if (devices.isError) return 'unavailable';
    return devices.isPending ? 'checking' : 'notDetected';
  }

  return (
    <SettingsSection title={t('deviceIntegration')} description={t('installBody')}>
      <Surface className="flex flex-col gap-4" data-testid="device-integration">
        <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
          {t('installHeading')}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            className={interactiveTileClass}
            onClick={() => void installPwa()}
            aria-disabled={pwaDetected}
          >
            <TileHeading icon="download" state={pwaDetected ? 'detected' : 'notDetected'}>
              {t('browserApp')}
            </TileHeading>
            <span className="text-xs text-muted-foreground">{t('browserAppBody')}</span>
          </button>
          <button
            type="button"
            className={interactiveTileClass}
            onClick={() => setDialog('android')}
          >
            <TileHeading
              icon="device-mobile"
              state={status(registered.some((device) => device.type === 'ANDROID'))}
            >
              {t('androidApp')}
            </TileHeading>
            <span className="text-xs text-muted-foreground">{t('androidAppBody')}</span>
          </button>
          <div className={tileClass}>
            <TileHeading icon="puzzle">{t('extensionApp')}</TileHeading>
            <p className="text-xs text-muted-foreground">{t('extensionBody')}</p>
            <div className="flex flex-wrap gap-2">
              {stores.map(({ key, platform, href }) => (
                <a
                  key={key}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={pillButtonClasses({
                    variant: 'outline',
                    size: 'sm',
                    className: 'gap-1.5',
                  })}
                >
                  {t(key)}
                  <InstallIndicator
                    state={status(
                      registered.some(
                        (device) =>
                          device.type === 'BROWSER_EXTENSION' && device.platform === platform,
                      ),
                    )}
                  />
                </a>
              ))}
            </div>
          </div>
        </div>
      </Surface>
      <ExtensionLoginTokenCard />
      <LoggedInDevices />
      {dialog ? <InstallDialog kind={dialog} dismiss={() => setDialog(null)} /> : null}
    </SettingsSection>
  );
}
