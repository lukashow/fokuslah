'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Badge, PillButton } from '@/components/design';

/**
 * The CAMERA_MONITORING consent disclosure (attention-monitoring §3 flow 1):
 * what is processed, that frames never leave the device, how to turn it off.
 * Mirrors the screen consent dialog chrome.
 */
export function CameraConsentDialog({
  pending,
  failed,
  onAccept,
  onDismiss,
}: {
  pending: boolean;
  failed: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations('calibrate.consent');
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="camera-consent-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onDismiss();
      }}
      className="dialog-anim m-auto w-[min(92vw,28rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <Badge variant="ink">{t('eyebrow')}</Badge>
      <h2 id="camera-consent-heading" className="mt-4 text-2xl font-semibold">
        {t('title')}
      </h2>
      <p className="mt-2 text-sm">{t('explain')}</p>
      <p className="mt-2 text-sm">{t('onDevice')}</p>
      <p className="my-3 text-sm text-muted-foreground">{t('optional')}</p>
      {failed ? <p role="alert">{t('error')}</p> : null}
      <div className="flex flex-wrap gap-2">
        <PillButton disabled={pending} onClick={onAccept}>
          {t('accept')}
        </PillButton>
        <PillButton disabled={pending} variant="outline" onClick={onDismiss}>
          {t('cancel')}
        </PillButton>
      </div>
    </dialog>
  );
}
