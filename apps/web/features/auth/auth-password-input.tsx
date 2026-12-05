'use client';
import { useId, useState, type ComponentPropsWithoutRef } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';

export const authInputClass =
  'auth-input w-full rounded-control border border-border bg-muted/40 px-4 py-2.5 text-foreground placeholder:text-muted-foreground dark:border-white/15 dark:bg-white/5 aria-invalid:border-destructive';

export function AuthPasswordInput({
  label,
  id,
  className,
  ...props
}: Omit<ComponentPropsWithoutRef<'input'>, 'type'> & { label: string }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  const t = useTranslations('auth.firebase');
  return (
    <div className="grid gap-1">
      <label htmlFor={inputId}>{label}</label>
      <div className="relative">
        <input
          {...props}
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={cn(authInputClass, 'pr-12', className)}
        />
        <button
          type="button"
          aria-label={t(visible ? 'hidePassword' : 'showPassword')}
          aria-controls={inputId}
          onClick={() => setVisible(!visible)}
          disabled={props.disabled}
          className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon name={visible ? 'eye-off' : 'eye'} className="size-5" />
        </button>
      </div>
    </div>
  );
}
