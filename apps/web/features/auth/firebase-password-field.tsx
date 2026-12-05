'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PasswordValidationStatus } from 'firebase/auth';
import { RegisterSchema } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';
import { AuthPasswordInput } from './auth-password-input';
import { AuthErrorAlert } from './auth-error-alert';
import { isAuthUiPreview } from '@/lib/firebase-auth-boundary';

const passwordSchema = RegisterSchema.shape.password;

export function FirebasePasswordField({
  value,
  onChange,
  rejected,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  rejected: boolean;
  label?: string;
}) {
  const t = useTranslations('auth.firebase');
  const id = useId();
  const initialPolicy = useRef<Promise<PasswordValidationStatus> | null>(null);
  const [status, setStatus] = useState<PasswordValidationStatus>();
  const policyFailed = useRef(false);
  const previousRejection = useRef(false);
  const [focused, setFocused] = useState(false);
  const [focusCount, setFocusCount] = useState(0);

  useEffect(() => {
    const newlyRejected = rejected && !previousRejection.current;
    previousRejection.current = rejected;
    if (isAuthUiPreview() || (!focusCount && !rejected && !value)) return;
    if (newlyRejected && policyFailed.current) {
      initialPolicy.current = null;
      policyFailed.current = false;
    }
    let current = true;
    void (async () => {
      const { openFirebase, sdk } = await import('./firebase-client');
      const auth = await openFirebase();
      if (!current) return;
      // A single initial request loads the policy. The SDK checks typed passwords locally.
      initialPolicy.current ??= sdk.validatePassword(auth, '');
      const initial = await initialPolicy.current;
      if (!current) return;
      const validation = value ? await sdk.validatePassword(auth, value) : initial;
      if (current) {
        setStatus(validation);
      }
    })().catch(() => {
      if (current) {
        // Retry on a new focus or rejection, not on every keystroke.
        policyFailed.current = true;
      }
    });
    return () => {
      current = false;
    };
  }, [focusCount, value, rejected]);

  const min = passwordSchema.minLength ?? 0;
  const max = passwordSchema.maxLength ?? Number.MAX_SAFE_INTEGER;
  const provider = status?.passwordPolicy.customStrengthOptions;
  const effectiveMin = Math.max(min, provider?.minPasswordLength ?? min);
  const effectiveMax = Math.min(max, provider?.maxPasswordLength ?? max);
  const local = passwordSchema.safeParse(value);
  const rules = [
    {
      key: 'local',
      label: t('passwordRules.local'),
      met: local.success || !local.error.issues.some((issue) => issue.code === 'invalid_format'),
    },
    {
      key: 'min',
      label: t('passwordRules.min', { count: effectiveMin }),
      met: value.length >= effectiveMin,
    },
    {
      key: 'max',
      label: t('passwordRules.max', { count: effectiveMax }),
      met: value.length <= effectiveMax,
    },
    { key: 'upper', label: t('passwordRules.upper'), met: status?.containsUppercaseLetter },
    { key: 'lower', label: t('passwordRules.lower'), met: status?.containsLowercaseLetter },
    { key: 'number', label: t('passwordRules.number'), met: status?.containsNumericCharacter },
    {
      key: 'special',
      label: t('passwordRules.special'),
      met: status?.containsNonAlphanumericCharacter,
    },
  ].filter((rule) => rule.met !== undefined);
  const showRules = focused || rejected || (value.length > 0 && rules.some((rule) => !rule.met));

  return (
    <div
      className="grid gap-2"
      onFocus={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        if (policyFailed.current) {
          initialPolicy.current = null;
          policyFailed.current = false;
        }
        setFocusCount((count) => count + 1);
        setFocused(true);
      }}
      onBlur={(event) => {
        const target = event.relatedTarget;
        if (event.currentTarget.contains(target)) return;
        if (
          target instanceof HTMLButtonElement &&
          target.type === 'submit' &&
          target.form === event.currentTarget.closest('form')
        ) {
          // Don't move the submit button between pointer-down and click.
          target.addEventListener('blur', () => setFocused(false), { once: true });
        } else {
          setFocused(false);
        }
      }}
    >
      <AuthPasswordInput
        label={label ?? t('password')}
        required
        autoComplete="new-password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={showRules ? id : undefined}
        aria-invalid={rejected || undefined}
      />
      {showRules && (
        <div
          id={id}
          className="grid gap-2 rounded-tile border border-border bg-muted/40 px-3 py-3 text-sm"
        >
          <p className="font-medium text-foreground">
            {t(status ? 'passwordRules.title' : 'passwordRules.localTitle')}
          </p>
          {rejected && <AuthErrorAlert>{t('passwordRules.policyRejected')}</AuthErrorAlert>}
          <ul className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
            {rules.map((rule) => {
              const state = !value ? 'pending' : rule.met ? 'met' : 'missing';
              return (
                <li
                  key={rule.key}
                  data-password-rule={rule.key}
                  data-state={state}
                  className="flex items-start gap-2 text-muted-foreground data-[state=missing]:text-destructive data-[state=met]:text-emerald-700 dark:data-[state=met]:text-emerald-400"
                >
                  <Icon
                    name={state === 'met' ? 'circle-check' : state === 'missing' ? 'x' : 'minus'}
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span>
                    <span className="sr-only">{t(`passwordRules.${state}`)} </span>
                    {rule.label}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
