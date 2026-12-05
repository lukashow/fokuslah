'use client';
import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { canTemporarilyUnlock, EMERGENCY_UNLOCK_PHRASES } from '@fokuslah/shared';
import { hasErrorCode } from '@fokuslah/sdk';
import { Surface, PillButton } from '@/components/design';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@fokuslah/ui';
import { Failure, Field, fieldClass, Loading } from '@/components/catalog/presentation';
import { useActiveFocusSessionQuery } from '@/features/focus-sessions/hooks';
import { usePreferencesQuery } from '@/features/users/hooks';
import { useBlockingState, useEmergencyUnlock, useTemporaryUnlock } from './blocking-api';
import { usePolicyFreshness } from './use-policy-freshness';

export function UnlockSettings() {
  const t = useTranslations('blocking'),
    fmt = useFormatter(),
    state = useBlockingState(),
    active = useActiveFocusSessionQuery(),
    prefs = usePreferencesQuery();
  const temp = useTemporaryUnlock(),
    emergency = useEmergencyUnlock(),
    dialog = useRef<HTMLDialogElement>(null);
  const [minutes, setMinutes] = useState(5),
    [phrase, setPhrase] = useState('');
  const submitting = useRef(false);
  const fresh = usePolicyFreshness(state.data);
  const row = active.data?.session;
  const permitted = canTemporarilyUnlock(
    row ? { phase: row.currentPhase, runState: row.runState, pauseReason: row.pauseReason } : null,
  );
  const error = state.error ?? active.error ?? prefs.error;
  if (error)
    return (
      <Failure
        error={error}
        retry={() => {
          void state.refetch();
          void active.refetch();
          void prefs.refetch();
        }}
      />
    );
  if (!state.data || !active.data || !prefs.data) return <Loading />;
  const required = EMERGENCY_UNLOCK_PHRASES[prefs.data.locale];
  return (
    <Surface className="grid content-start gap-4">
      <h2 className="text-lg font-medium tracking-tight">{t('unlocks')}</h2>
      {fresh ? (
        <p className="text-sm">
          {t('policyStatus', {
            focus: t(state.data.focusLock.active ? 'on' : 'off'),
            daily: t(state.data.dailyLock.active ? 'on' : 'off'),
          })}
        </p>
      ) : (
        <div role="status">
          <p>{t('expired')}</p>
          <PillButton
            variant="outline"
            size="sm"
            disabled={state.isFetching}
            onClick={() => void state.refetch()}
          >
            {t('refreshPolicy')}
          </PillButton>
        </div>
      )}
      {fresh && state.data.unlock && (
        <p role="status">
          {t('activeUntil', {
            time: fmt.dateTime(new Date(state.data.unlock.endsAt), {
              hour: 'numeric',
              minute: '2-digit',
              timeZone: prefs.data.timezone,
            }),
          })}
        </p>
      )}
      <Field label={t('minutes')}>
        <Select value={String(minutes)} onValueChange={(value) => setMinutes(Number(value))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[5, 10, 15].map((n) => (
              <SelectItem key={n} value={String(n)}>
                {t('minuteValue', { n })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <p id="temporary-hint" className="text-sm text-muted-foreground">
        {t('tempHint')}
      </p>
      <PillButton
        aria-describedby="temporary-hint"
        disabled={!permitted || temp.isPending}
        onClick={() => temp.mutate(minutes)}
      >
        {t('temporary')}
      </PillButton>
      {temp.isSuccess && <p role="status">{t('temporaryDone')}</p>}
      {temp.isError &&
        (hasErrorCode(temp.error, 'ENFORCEMENT_UNLOCK_NOT_ALLOWED') ? (
          <p role="alert">{t('tempHint')}</p>
        ) : (
          <Failure error={temp.error} />
        ))}
      <PillButton
        variant="outline"
        disabled={emergency.isPending}
        onClick={() => {
          if (submitting.current) return;
          emergency.reset();
          setPhrase('');
          dialog.current?.showModal();
        }}
      >
        {t('emergency')}
      </PillButton>
      {emergency.isSuccess && <p role="status">{t('emergencyDone')}</p>}
      <dialog
        ref={dialog}
        onCancel={(e) => {
          if (submitting.current) e.preventDefault();
        }}
        aria-labelledby="emergency-heading"
        className="dialog-anim m-auto w-[min(28rem,90vw)] rounded-panel border border-border bg-background p-6 text-foreground backdrop:bg-black/40"
      >
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (submitting.current || !phrase.trim()) return;
            submitting.current = true;
            emergency.mutate(phrase, {
              onSuccess: () => dialog.current?.close(),
              onSettled: () => {
                submitting.current = false;
              },
            });
          }}
        >
          <h3 id="emergency-heading" className="text-lg font-medium tracking-tight">
            {t('emergency')}
          </h3>
          <p>{t('emergencyHint')}</p>
          <p id="unlock-required" className="rounded-tile bg-muted p-3 font-medium">
            {required}
          </p>
          <Field label={t('phrase')}>
            <input
              autoComplete="off"
              required
              aria-describedby="unlock-required"
              className={fieldClass}
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
            />
          </Field>
          {emergency.isError &&
            (hasErrorCode(emergency.error, 'ENFORCEMENT_PHRASE_MISMATCH') ? (
              <p role="alert">{t('mismatch')}</p>
            ) : hasErrorCode(emergency.error, 'ENFORCEMENT_UNLOCK_LIMIT') ? (
              <p role="alert">{t('limit')}</p>
            ) : (
              <Failure error={emergency.error} />
            ))}
          <div className="flex flex-wrap gap-2">
            <PillButton type="submit" disabled={emergency.isPending || !phrase.trim()}>
              {t('confirm')}
            </PillButton>
            <PillButton
              variant="outline"
              disabled={emergency.isPending}
              onClick={() => {
                if (!submitting.current) dialog.current?.close();
              }}
            >
              {t('cancel')}
            </PillButton>
          </div>
        </form>
      </dialog>
    </Surface>
  );
}
