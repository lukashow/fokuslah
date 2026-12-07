'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { AndroidDownloadQrs } from '@/features/devices/android-download-qr';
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

      <div className="mt-5 grid gap-3">
        <AndroidDownloadQrs editions={['extended']} />
        <PillButton variant="outline" onClick={onDismiss}>
          {t('close')}
        </PillButton>
      </div>
    </dialog>
  );
}
