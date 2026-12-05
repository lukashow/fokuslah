import type { ReactNode } from 'react';
import { Icon } from '@fokuslah/ui';

export function AuthErrorAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-foreground"
    >
      <Icon name="alert-triangle" className="mt-0.5 size-4 shrink-0 text-destructive" />
      <span>{children}</span>
    </div>
  );
}
