'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '@fokuslah/ui';
import { PillButton, Surface, pillButtonClasses } from '@/components/design';
import { SettingsSection } from '@/components/layout/settings-section';
import { useDevicesQuery } from '@/features/devices';
import { ANDROID_APK_URLS } from '@/lib/android-download-urls';
import { EXTENSION_STORE_URLS } from '@/lib/extension-store-urls';
import { AndroidSetupDialog } from '@/features/users/onboarding/android-setup-dialog';
import { ExtensionSetupDialog } from '@/features/users/onboarding/extension-setup-dialog';
import { ExtensionLoginTokenCard } from './extension-login-token-card';
import { LoggedInDevices } from './logged-in-devices';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallState = 'detected' | 'notDetected' | 'checking' | 'unavailable';
type Dialog = 'pwa' | 'android' | 'extension';

const displayMode = '(display-mode: standalone)';
const tileClass = 'flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3 text-left';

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

function InstallDialog({ dismiss }: { dismiss: () => void }) {
  const t = useTranslations('pwa');
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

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
        {t('browserApp')}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{t('installHint')}</p>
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
        <div className="grid gap-3 md:grid-cols-3">
          <div className={tileClass}>
            <TileHeading icon="device-desktop" state={pwaDetected ? 'detected' : 'notDetected'}>
              {t('browserApp')}
            </TileHeading>
            <span className="text-xs text-muted-foreground">{t('browserAppBody')}</span>
            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <PillButton size="sm" disabled={pwaDetected} onClick={() => void installPwa()}>
                {t('installAction')}
              </PillButton>
            </div>
          </div>

          <div className={tileClass}>
            <TileHeading
              icon="device-mobile"
              state={status(registered.some((device) => device.type === 'ANDROID'))}
            >
              {t('androidApp')}
            </TileHeading>
            <span className="text-xs text-muted-foreground">{t('androidAppBody')}</span>
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
              <a
                href={ANDROID_APK_URLS.standard}
                className={pillButtonClasses({ variant: 'outline', size: 'sm' })}
              >
                <Icon name="download" className="size-3.5" />
                {t('androidEditions.standard')}
              </a>
              <a
                href={ANDROID_APK_URLS.extended}
                className={pillButtonClasses({ variant: 'outline', size: 'sm' })}
              >
                <Icon name="download" className="size-3.5" />
                {t('androidEditions.extended')}
              </a>
              <PillButton variant="ghost" size="sm" onClick={() => setDialog('android')}>
                {t('setupGuide')}
              </PillButton>
            </div>
          </div>

          <div className={tileClass}>
            <TileHeading
              icon="puzzle"
              state={status(registered.some((device) => device.type === 'BROWSER_EXTENSION'))}
            >
              {t('extensionApp')}
            </TileHeading>
            <span className="text-xs text-muted-foreground">{t('extensionBody')}</span>
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
              {(['chrome', 'firefox'] as const).map((store) => (
                <a
                  key={store}
                  href={EXTENSION_STORE_URLS[store]}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-control border border-black/10 bg-white px-2.5 py-1.5 text-ink transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15 dark:focus-visible:ring-white/60"
                >
                  <Icon
                    name={store === 'chrome' ? 'brand-chrome' : 'brand-firefox'}
                    className="size-5"
                  />
                  <span className="flex flex-col leading-tight">
                    <span className="text-[9px] font-medium uppercase tracking-wide opacity-60">
                      {t('getFrom')}
                    </span>
                    <span className="text-xs font-semibold">{t(store)}</span>
                  </span>
                  <InstallIndicator
                    state={status(
                      registered.some(
                        (device) =>
                          device.type === 'BROWSER_EXTENSION' &&
                          device.platform === store.toUpperCase(),
                      ),
                    )}
                  />
                </a>
              ))}
              <PillButton variant="ghost" size="sm" onClick={() => setDialog('extension')}>
                {t('setupGuide')}
              </PillButton>
            </div>
          </div>
        </div>
      </Surface>
      <ExtensionLoginTokenCard />
      <LoggedInDevices />
      {dialog === 'pwa' ? <InstallDialog dismiss={() => setDialog(null)} /> : null}
      {dialog === 'android' ? <AndroidSetupDialog onDismiss={() => setDialog(null)} /> : null}
      {dialog === 'extension' ? <ExtensionSetupDialog onDismiss={() => setDialog(null)} /> : null}
    </SettingsSection>
  );
}
