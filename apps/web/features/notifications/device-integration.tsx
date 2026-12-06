'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { PillButton, Surface } from '@/components/design';
import { SettingsSection } from '@/components/layout/settings-section';
import { ExtensionLoginTokenCard } from './extension-login-token-card';
import { LoggedInDevices } from './logged-in-devices';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Device integration settings: install the app (PWA prompt) and the companion
 * surface overview (Android app, browser extension), migrated from the former
 * "Install Fokuslah" app-integration block in preferences.
 */
export function DeviceIntegrationSettings() {
  const t = useTranslations('pwa');
  const [install, setInstall] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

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

  return (
    <SettingsSection title={t('deviceIntegration')} description={t('installBody')}>
      <Surface className="flex flex-col gap-4" data-testid="device-integration">
        <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
          {t('installHeading')}
        </h2>
        <div className="grid content-start gap-3">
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
        </div>
      </Surface>

      <ExtensionLoginTokenCard />

      <LoggedInDevices />
    </SettingsSection>
  );
}
