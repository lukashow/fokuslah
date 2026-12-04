'use client';
import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { isApiError } from '@fokuslah/sdk';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon, type IconName } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import { Badge, PillButton, Surface } from '@/components/design';
import { Skeleton } from '@/components/design/skeleton';

export const fieldClass =
  'min-w-0 w-full rounded-control border border-input bg-background px-4 py-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring';
export const rowClass =
  'flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 last:border-0';
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}
export function CatalogHeading({
  eyebrow,
  title,
  description,
  icon,
  variant,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: IconName;
  variant: 'lavender' | 'sage' | 'sky';
}) {
  return (
    <Surface
      variant={variant}
      radius="panel"
      className="flex items-center justify-between gap-4 p-6 sm:p-8"
    >
      <div className="grid gap-2">
        <Badge variant="ink" className="w-fit">
          {eyebrow}
        </Badge>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="max-w-prose text-sm">{description}</p>
      </div>
      <Icon name={icon} aria-hidden="true" className="hidden size-12 shrink-0 sm:block" />
    </Surface>
  );
}
export function Loading() {
  const t = useTranslations('catalog');
  return (
    <div role="status" aria-label={t('loading')} className="grid gap-3">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-16" />
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}
export function Failure({ error, retry }: { error: unknown; retry?: () => void }) {
  const t = useTranslations('catalog');
  if (!error) return null;
  const key = isApiError(error) ? error.error.code : 'UNKNOWN';
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-tile border border-border bg-background p-3 text-sm"
    >
      <span>{t.has('errors.' + key) ? t('errors.' + key) : t('errors.UNKNOWN')}</span>
      {retry && (
        <PillButton variant="outline" size="sm" onClick={retry}>
          {t('retry')}
        </PillButton>
      )}
      {key === 'UNAUTHENTICATED' && (
        <Link className="underline" href={APP_ROUTES.LOGIN}>
          {t('login')}
        </Link>
      )}
    </div>
  );
}
export function SessionPending() {
  const t = useTranslations('catalog');
  return (
    <div className="grid gap-3">
      <Loading />
      <Link href={APP_ROUTES.LOGIN} className="w-fit text-sm underline">
        {t('login')}
      </Link>
    </div>
  );
}
