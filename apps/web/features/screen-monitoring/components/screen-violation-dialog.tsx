'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { Badge, PillButton } from '@/components/design';
export function ScreenViolationDialog({
  since,
  offset,
  message,
  category,
  acknowledge,
}: {
  since: number;
  offset: number;
  message: string;
  category?: string;
  acknowledge: () => void;
}) {
  const t = useTranslations('screen.live'),
    dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      el?.close();
      window.clearInterval(timer);
    };
  }, []);
  // Portal to the body: the live-screen drawer may be visually hidden when
  // closed, and a display:none ancestor would suppress the modal top layer.
  return createPortal(
    <dialog
      ref={dialog}
      data-confirmed-violation="true"
      role="alertdialog"
      aria-labelledby="screen-alert-heading"
      aria-describedby="screen-alert-message"
      onCancel={(e) => e.preventDefault()}
      className="dialog-anim fixed inset-0 m-auto w-[min(92vw,28rem)] rounded-card bg-background p-6 text-foreground shadow-lg backdrop:bg-black/60"
    >
      <div className="grid justify-items-start gap-4">
        <Badge variant="peach">{t('title')}</Badge>
        <h2 id="screen-alert-heading" className="text-2xl font-semibold">
          {t('returnTitle')}
        </h2>
        <p id="screen-alert-message">
          {message} {category}
        </p>
        <span role="timer" aria-live="off">
          {t('duration', { seconds: Math.max(0, Math.floor((now + offset - since) / 1000)) })}
        </span>
        <PillButton onClick={acknowledge}>{t('imBack')}</PillButton>
      </div>
    </dialog>,
    document.body,
  );
}
