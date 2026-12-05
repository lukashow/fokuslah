'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Badge, PillButton, Surface } from '@/components/design';
import { useResetOnboardingMutation } from './hooks';

/**
 * FR-USR-13: lets a user restart the guided setup from step 1. Only the
 * onboarding markers reset on the server; goals, consents, calendar
 * availability and paired devices stay intact. A full reload after the reset
 * guarantees the wizard starts from a clean state.
 */
export function ResetOnboarding() {
  const t = useTranslations('settings.preferences.reset');
  const locale = useLocale();
  const reset = useResetOnboardingMutation();
  const [confirming, setConfirming] = useState(false);

  const confirm = () =>
    reset.mutate(undefined, {
      onSuccess: () => {
        setConfirming(false);
        window.location.assign(`/${locale}${APP_ROUTES.ONBOARDING}`);
      },
    });

  return (
    <>
      <Surface className="flex flex-col gap-3" data-testid="reset-onboarding">
        <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
          {t('title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('body')}</p>
        <PillButton
          size="sm"
          variant="outline"
          className="w-fit"
          disabled={reset.isPending}
          onClick={() => setConfirming(true)}
        >
          {t('action')}
        </PillButton>
      </Surface>

      {confirming ? (
        <ResetOnboardingDialog
          pending={reset.isPending}
          failed={reset.isError}
          onConfirm={confirm}
          onDismiss={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}

function ResetOnboardingDialog({
  pending,
  failed,
  onConfirm,
  onDismiss,
}: {
  pending: boolean;
  failed: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  const t = useTranslations('settings.preferences.reset.dialog');
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="reset-onboarding-heading"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onDismiss();
      }}
      className="dialog-anim m-auto w-[min(92vw,28rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <Badge variant="ink">{t('eyebrow')}</Badge>
      <h2 id="reset-onboarding-heading" className="mt-4 text-2xl font-semibold">
        {t('title')}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{t('body')}</p>
      {failed ? (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {t('error')}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2">
        <PillButton variant="danger" disabled={pending} onClick={onConfirm}>
          {t('confirm')}
        </PillButton>
        <PillButton variant="outline" disabled={pending} onClick={onDismiss}>
          {t('cancel')}
        </PillButton>
      </div>
    </dialog>
  );
}
