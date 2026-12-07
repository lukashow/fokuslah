'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon, type IconName } from '@fokuslah/ui';
import { Badge, PillButton } from '@/components/design';
import { EXTENSION_STORE_URLS } from '@/lib/extension-store-urls';
import { Link } from '@/i18n/navigation';

/**
 * Opened from the browser-blocking card when no extension installation is
 * registered. Points at the public store listings, with the unsigned build as
 * a developer-mode fallback. Uses the local Tabler brand icons so the badges
 * stay style-aware and never request third-party assets (PRV-08).
 */
const STORE_LINKS: ReadonlyArray<{
  key: 'chrome' | 'firefox';
  icon: IconName;
  href: string;
}> = [
  {
    key: 'chrome',
    icon: 'brand-chrome',
    href: EXTENSION_STORE_URLS.chrome,
  },
  {
    key: 'firefox',
    icon: 'brand-firefox',
    href: EXTENSION_STORE_URLS.firefox,
  },
];

export function ExtensionInstallDialog({ onDismiss }: { onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations('focus.proctoring.extensionDialog');
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="extension-install-heading"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className="dialog-anim m-auto w-[min(92vw,30rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <Badge variant="ink">{t('eyebrow')}</Badge>
      <h2 id="extension-install-heading" className="mt-4 text-2xl font-semibold">
        {t('title')}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{t('body')}</p>

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {STORE_LINKS.map((store) => (
          <a
            key={store.key}
            href={store.href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2.5 rounded-control border border-black/10 bg-white px-3 py-2 text-ink transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15 dark:focus-visible:ring-white/60"
          >
            <Icon name={store.icon} className="size-6" />
            <span className="flex flex-col leading-tight">
              <span className="text-[10px] font-medium uppercase tracking-wide opacity-60">
                {t('getFrom')}
              </span>
              <span className="text-sm font-semibold">{t(store.key)}</span>
            </span>
          </a>
        ))}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        {t('loginCodeNote')}{' '}
        <Link
          href={APP_ROUTES.SETTINGS_DEVICES}
          onClick={onDismiss}
          className="font-medium text-foreground underline underline-offset-4"
        >
          {t('loginCodeLink')}
        </Link>
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <a
          href="/downloads/fokuslah-extension-chrome.zip"
          download
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground underline-offset-4 hover:underline"
        >
          <Icon name="download" className="size-3.5" />
          {t('downloadZip')}
        </a>
        <PillButton variant="outline" onClick={onDismiss}>
          {t('close')}
        </PillButton>
      </div>
    </dialog>
  );
}
