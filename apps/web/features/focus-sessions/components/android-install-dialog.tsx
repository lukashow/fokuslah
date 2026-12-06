'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { Badge, PillButton } from '@/components/design';

/**
 * Opened from the mobile-app-blocking card when no active Android device is
 * registered on the account. Guides the user to install and sign in on the
 * Android app without triggering a camera Hand-Detection Companion Offer.
 */
export function AndroidInstallDialog({ onDismiss }: { onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations('focus.proctoring.androidDialog');
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="android-install-heading"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className="dialog-anim m-auto w-[min(92vw,30rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <Badge variant="ink">{t('eyebrow')}</Badge>
      <h2 id="android-install-heading" className="mt-4 text-2xl font-semibold">
        {t('title')}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{t('body')}</p>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <a
          href="/downloads/android-latest"
          className="inline-flex items-center gap-1.5 rounded-control border border-black/10 bg-white px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15 dark:focus-visible:ring-white/60"
        >
          <Icon name="download" className="size-4" />
          {t('downloadApk')}
        </a>
        <PillButton variant="outline" onClick={onDismiss}>
          {t('close')}
        </PillButton>
      </div>
    </dialog>
  );
}
