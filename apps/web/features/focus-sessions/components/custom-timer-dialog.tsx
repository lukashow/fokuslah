'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { SESSION_TIMER_BOUNDS } from '@fokuslah/shared';
import { NumberInput } from '@fokuslah/ui';
import { Badge, PillButton } from '@/components/design';
import { PillLink } from '@/components/design/pill-link';
import { buildCustomTimerHref } from './custom-timer';

/**
 * Dashboard "Custom" preset card dialog: collects the four Pomodoro numbers
 * (focus minutes, short break, long break, planned cycles) and deep-links to
 * the focus setup form with the timer prefilled as a custom configuration.
 * Values are constrained to the BR-SES-17 bounds so the setup form's schema
 * never rejects what this dialog produced.
 */
export function CustomTimerDialog({ onDismiss }: { onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations('dashboard.custom');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(5);
  const [longBreakMinutes, setLongBreakMinutes] = useState(15);
  const [plannedCycles, setPlannedCycles] = useState(4);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const fields = [
    { key: 'focusMinutes' as const, value: focusMinutes, set: setFocusMinutes },
    { key: 'shortBreakMinutes' as const, value: shortBreakMinutes, set: setShortBreakMinutes },
    { key: 'longBreakMinutes' as const, value: longBreakMinutes, set: setLongBreakMinutes },
    { key: 'plannedCycles' as const, value: plannedCycles, set: setPlannedCycles },
  ];

  return (
    <dialog
      ref={ref}
      aria-labelledby="custom-timer-title"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className="dialog-anim m-auto w-[min(92vw,28rem)] rounded-card border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <Badge variant="ink">{t('eyebrow')}</Badge>
      <h2 id="custom-timer-title" className="mt-4 text-2xl font-semibold">
        {t('title')}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{t('body')}</p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        {fields.map((field) => (
          <label key={field.key} className="flex flex-col gap-1 text-xs font-medium">
            {t(`fields.${field.key}`)}
            <NumberInput
              name={`custom-${field.key}`}
              min={SESSION_TIMER_BOUNDS[field.key].min}
              max={SESSION_TIMER_BOUNDS[field.key].max}
              decrementLabel={t('decrease', { field: t(`fields.${field.key}`) })}
              incrementLabel={t('increase', { field: t(`fields.${field.key}`) })}
              value={field.value}
              onChange={(event) => field.set(Number(event.target.value))}
            />
          </label>
        ))}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">{t('boundsHint')}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <PillLink
          href={buildCustomTimerHref({ focusMinutes, shortBreakMinutes, longBreakMinutes, plannedCycles })}
        >
          {t('start')}
        </PillLink>
        <PillButton variant="outline" onClick={onDismiss}>
          {t('cancel')}
        </PillButton>
      </div>
    </dialog>
  );
}
