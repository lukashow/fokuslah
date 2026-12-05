'use client';
import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { AI_QUOTA_SCREEN_CHECK } from '@fokuslah/shared';
import { Badge, PillButton } from '@/components/design';
export function ScreenConsentDialog({
  pending,
  failed,
  direct = false,
  onAccept,
  onDismiss,
}: {
  pending: boolean;
  failed: boolean;
  /** CR-0023 direct flow: combined disclosure, one button records consent and opens the picker. */
  direct?: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    t = useTranslations('screen');
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="screen-consent-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onDismiss();
      }}
      className="dialog-anim m-auto w-[min(92vw,28rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <Badge variant="ink">{t('eyebrow')}</Badge>
      <h2 id="screen-consent-heading" className="mt-4 text-2xl font-semibold">
        {t('consent.title')}
      </h2>
      <p className="mt-2 text-sm">{t('consent.explain')}</p>
      <p className="mt-2 text-sm">{t('consent.quota', { limit: AI_QUOTA_SCREEN_CHECK })}</p>
      {direct && <p className="mt-2 text-sm">{t('fallbackDisclosure')}</p>}
      <p className="my-3 text-sm text-muted-foreground">{t('consent.optional')}</p>
      {failed && <p role="alert">{t('error')}</p>}
      <div className="flex flex-wrap gap-2">
        <PillButton disabled={pending} onClick={onAccept}>
          {direct ? t('consent.acceptShare') : t('consent.accept')}
        </PillButton>
        <PillButton disabled={pending} variant="outline" onClick={onDismiss}>
          {t('consent.cancel')}
        </PillButton>
      </div>
    </dialog>
  );
}
