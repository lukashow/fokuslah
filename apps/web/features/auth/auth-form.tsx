'use client';
import { useId } from 'react';
import { AuthPasswordInput, authInputClass } from './auth-password-input';
import { PillButton } from '@/components/design';

/**
 * Client-side password policy (FR-AUTH-01), mirrors
 * `PasswordSchema` in `@fokuslah/schemas`: 8–72 chars, at least one
 * letter and one digit.
 */
const PASSWORD_POLICY = /^(?=.*[A-Za-z])(?=.*[0-9]).{8,72}$/;

export function isPasswordValid(password: string): boolean {
  return PASSWORD_POLICY.test(password);
}

interface AuthFormProps {
  labels: { email?: string; displayName?: string; password?: string };
  /** Adds a confirm-password field with match + policy validation. */
  confirmPassword?: {
    label: string;
    policyMessage: string;
    mismatchMessage: string;
  };
  submit: string;
  submitting: string;
  onSubmit: (values: Record<string, string>) => void | Promise<void>;
  busy: boolean;
  credentialMinLength?: number;
  children?: React.ReactNode;
}

/**
 * Minimal shared form scaffold: labels + auth inputs + a pill submit
 * button. Validation messages and error branching stay in the callers so each
 * page maps its own error codes — except the shared password policy and
 * confirmation check, which this component enforces client-side.
 */
export function AuthForm({
  labels,
  confirmPassword,
  submit,
  submitting,
  onSubmit,
  busy,
  credentialMinLength,
  children,
}: AuthFormProps) {
  const ids = {
    email: useId(),
    displayName: useId(),
    password: useId(),
    confirm: useId(),
  };
  const fields = Object.keys(labels) as Array<'email' | 'displayName' | 'password'>;

  const submitHandler = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values: Record<string, string> = {};
    for (const field of fields) {
      const element = document.getElementById(ids[field]) as HTMLInputElement | null;
      if (element) values[field] = element.value;
    }
    if (confirmPassword) {
      const confirm = document.getElementById(ids.confirm) as HTMLInputElement | null;
      const password = values.password ?? '';
      if (!isPasswordValid(password) || (confirm?.value ?? '') !== password) return;
    }
    void onSubmit(values);
  };

  const confirmError = (event: React.FocusEvent<HTMLInputElement>) => {
    if (!confirmPassword) return;
    const password = (document.getElementById(ids.password) as HTMLInputElement | null)?.value;
    if (!password) return;
    const message = document.getElementById(`${ids.confirm}-error`);
    if (message) {
      message.textContent = !isPasswordValid(password)
        ? confirmPassword.policyMessage
        : event.target.value !== password
          ? confirmPassword.mismatchMessage
          : '';
    }
  };

  return (
    <form
      className="flex w-full flex-col gap-6"
      onSubmit={submitHandler}
      noValidate={confirmPassword ? true : undefined}
    >
      {fields.map((field) =>
        field === 'password' ? (
          <AuthPasswordInput
            key={field}
            label={labels.password ?? ''}
            id={ids.password}
            name="password"
            minLength={credentialMinLength}
            autoComplete={confirmPassword ? 'new-password' : 'current-password'}
            required
          />
        ) : (
          <label key={field} htmlFor={ids[field]} className="grid gap-1">
            {labels[field]}
            <input
              id={ids[field]}
              name={field}
              className={authInputClass}
              type={field === 'email' ? 'email' : 'text'}
              autoComplete={field === 'email' ? 'email' : 'name'}
              required
            />
          </label>
        ),
      )}
      {confirmPassword ? (
        <div className="flex flex-col gap-1.5">
          <AuthPasswordInput
            label={confirmPassword.label}
            id={ids.confirm}
            name="confirmPassword"
            autoComplete="new-password"
            required
            onBlur={confirmError}
          />
          <p
            id={`${ids.confirm}-error`}
            role="alert"
            aria-live="polite"
            className="min-h-4 text-xs text-red-600"
          />
        </div>
      ) : null}
      {children}
      <PillButton type="submit" size="lg" disabled={busy} className="h-12 w-full rounded-xl px-4">
        {busy ? submitting : submit}
      </PillButton>
    </form>
  );
}
