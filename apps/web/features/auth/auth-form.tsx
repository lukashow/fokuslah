'use client';
import { useId } from 'react';
import { InputField } from '@/components/forms/input-field';

interface AuthFormProps {
  labels: { email?: string; displayName?: string; password?: string };
  submit: string;
  submitting: string;
  onSubmit: (values: Record<string, string>) => void | Promise<void>;
  busy: boolean;
  children?: React.ReactNode;
}

/**
 * Minimal shared form scaffold: labels + inputs + a submit button. Validation
 * messages and error branching stay in the callers so each page maps its own
 * error codes. Inputs use native constraint hints plus noValidate.
 */
export function AuthForm({
  labels,
  submit,
  submitting,
  onSubmit,
  busy,
  children,
}: AuthFormProps) {
  const ids = { email: useId(), displayName: useId(), password: useId() };
  const fields = Object.keys(labels) as Array<'email' | 'displayName' | 'password'>;

  return (
    <form
      className="flex w-full max-w-sm flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const values: Record<string, string> = {};
        for (const field of fields) {
          const element = document.getElementById(ids[field]) as HTMLInputElement | null;
          if (element) values[field] = element.value;
        }
        void onSubmit(values);
      }}
    >
      {fields.map((field) => (
        <InputField
          key={field}
          label={labels[field] ?? field}
          id={ids[field]}
          name={field}
          type={field === 'password' ? 'password' : field === 'email' ? 'email' : 'text'}
          autoComplete={
            field === 'password' ? 'current-password' : field === 'email' ? 'email' : 'name'
          }
          required
        />
      ))}
      {children}
      <button
        type="submit"
        disabled={busy}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? submitting : submit}
      </button>
    </form>
  );
}