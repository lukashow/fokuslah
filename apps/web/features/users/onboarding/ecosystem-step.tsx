'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { PillButton } from '@/components/design';
import { useDevicesQuery } from '@/features/devices';
import { useBrowserInstallations } from '@/features/enforcement/blocking-api';
import { AndroidSetupDialog } from './android-setup-dialog';
import { ExtensionSetupDialog } from './extension-setup-dialog';

/** Outcome of a browser capability probe; `checking` renders the spinner. */
type CheckState = 'checking' | 'ready' | 'unavailable';

type Method = {
  key: 'headTracking' | 'screenMonitoring' | 'appBlocking' | 'handDetection' | 'websiteBlocking';
  icon: IconName;
};

const GROUPS: ReadonlyArray<{
  key: 'website' | 'phone' | 'extension';
  methods: ReadonlyArray<Method>;
}> = [
  {
    key: 'website',
    methods: [
      { key: 'headTracking', icon: 'face-id' },
      { key: 'screenMonitoring', icon: 'screen-share' },
    ],
  },
  {
    key: 'phone',
    methods: [
      { key: 'appBlocking', icon: 'device-mobile' },
      { key: 'handDetection', icon: 'hand-stop' },
    ],
  },
  {
    key: 'extension',
    methods: [{ key: 'websiteBlocking', icon: 'puzzle' }],
  },
];

async function probeMediaSupport(): Promise<{ camera: boolean; screen: boolean }> {
  const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  if (!media) return { camera: false, screen: false };

  let camera = typeof media.getUserMedia === 'function';
  if (camera) {
    try {
      const devices = await media.enumerateDevices();
      // A browser that redacts the list before permission still exposes devices
      // lazily on the first prompt, so an empty list is not a failure.
      camera = devices.length === 0 || devices.some((device) => device.kind === 'videoinput');
    } catch {
      camera = true;
    }
  }

  const screen =
    typeof media.getDisplayMedia === 'function' &&
    (typeof window === 'undefined' || window.isSecureContext);
  return { camera, screen };
}

function StatusLine({
  state,
  readyLabel,
  unavailableLabel,
}: {
  state: CheckState;
  readyLabel: string;
  unavailableLabel: string;
}) {
  const t = useTranslations('onboarding.ecosystem.status');
  if (state === 'checking') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <span
          aria-hidden="true"
          className="size-3.5 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
        />
        {t('checking')}
      </span>
    );
  }
  const ready = state === 'ready';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium',
        ready ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400',
      )}
    >
      <Icon name={ready ? 'circle-check' : 'circle-x'} className="size-4 shrink-0" />
      {ready ? readyLabel : unavailableLabel}
    </span>
  );
}

function MethodRow({
  method,
  status,
  action,
}: {
  method: Method;
  status: ReactNode;
  action?: ReactNode;
}) {
  const t = useTranslations('onboarding.ecosystem.methods');
  return (
    <li className="flex items-center gap-3 px-4 py-3.5 sm:gap-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-control bg-black/[0.04] text-ink dark:bg-white/[0.06] dark:text-white">
        <Icon name={method.icon} className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink dark:text-white">{t(`${method.key}.title`)}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t(`${method.key}.description`)}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {status}
        {action}
      </div>
    </li>
  );
}

export function EcosystemStep() {
  const t = useTranslations('onboarding.ecosystem');
  const devices = useDevicesQuery();
  const installations = useBrowserInstallations();
  const [media, setMedia] = useState<{ camera: CheckState; screen: CheckState }>({
    camera: 'checking',
    screen: 'checking',
  });
  const [androidDialog, setAndroidDialog] = useState(false);
  const [extensionDialog, setExtensionDialog] = useState(false);

  const closeDeviceDialog = () => {
    setAndroidDialog(false);
    setExtensionDialog(false);
    void devices.refetch();
    void installations.refetch();
  };

  useEffect(() => {
    let active = true;
    const started = Date.now();
    void probeMediaSupport().then(async (result) => {
      // Keep the checking state visible long enough to read it.
      const elapsed = Date.now() - started;
      if (elapsed < 400) await new Promise((resolve) => setTimeout(resolve, 400 - elapsed));
      if (!active) return;
      setMedia({
        camera: result.camera ? 'ready' : 'unavailable',
        screen: result.screen ? 'ready' : 'unavailable',
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const androidDevices = (devices.data ?? []).filter(
    (device) => device.type === 'ANDROID' && device.revokedAt === null,
  );
  const androidChecking = devices.isPending;
  const androidState: CheckState = androidChecking
    ? 'checking'
    : androidDevices.length > 0
      ? 'ready'
      : 'unavailable';
  const androidOnline = androidDevices.some((device) => device.online);

  const extensionChecking = installations.isPending;
  const extensionReady = (installations.data ?? []).length > 0;
  const extensionState: CheckState = extensionChecking
    ? 'checking'
    : extensionReady
      ? 'ready'
      : 'unavailable';

  const statusFor = (method: Method): ReactNode => {
    switch (method.key) {
      case 'headTracking':
        return (
          <StatusLine
            state={media.camera}
            readyLabel={t('status.cameraReady')}
            unavailableLabel={t('status.cameraUnavailable')}
          />
        );
      case 'screenMonitoring':
        return (
          <StatusLine
            state={media.screen}
            readyLabel={t('status.screenReady')}
            unavailableLabel={t('status.screenUnavailable')}
          />
        );
      case 'appBlocking':
        return (
          <StatusLine
            state={androidState}
            readyLabel={t('status.loggedIn', { count: androidDevices.length })}
            unavailableLabel={t('status.notConfigured')}
          />
        );
      case 'handDetection':
        return (
          <StatusLine
            state={androidState === 'ready' && !androidOnline ? 'unavailable' : androidState}
            readyLabel={t('status.phoneCameraReady')}
            unavailableLabel={
              androidDevices.length > 0 ? t('status.phoneOffline') : t('status.notConfigured')
            }
          />
        );
      case 'websiteBlocking':
        return (
          <StatusLine
            state={extensionState}
            readyLabel={t('status.extensionReady')}
            unavailableLabel={t('status.extensionUnavailable')}
          />
        );
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {t('eyebrow')}
        </p>
        <h1 className="mt-2 text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {t('title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <div className="flex flex-col gap-4">
        {GROUPS.map((group) => (
          <section key={group.key} className="flex flex-col gap-1.5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {t(`groups.${group.key}`)}
            </h2>
            <ul className="flex flex-col divide-y divide-black/10 rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/15">
              {group.methods.map((method) => (
                <MethodRow
                  key={method.key}
                  method={method}
                  status={statusFor(method)}
                  action={
                    method.key === 'appBlocking' || method.key === 'websiteBlocking' ? (
                      <PillButton
                        variant="outline"
                        size="sm"
                        className="whitespace-nowrap"
                        onClick={() =>
                          method.key === 'appBlocking'
                            ? setAndroidDialog(true)
                            : setExtensionDialog(true)
                        }
                      >
                        {t('actions.configure')}
                      </PillButton>
                    ) : undefined
                  }
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      {androidDialog ? <AndroidSetupDialog onDismiss={closeDeviceDialog} /> : null}
      {extensionDialog ? <ExtensionSetupDialog onDismiss={closeDeviceDialog} /> : null}
    </div>
  );
}
