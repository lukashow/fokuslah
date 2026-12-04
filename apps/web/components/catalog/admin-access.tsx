'use client';
import { type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Link } from '@/i18n/navigation';
import { useMeQuery } from '@/features/users';
import { useCatalogOwner } from '@/lib/catalog-query';
import { Failure, SessionPending, Loading } from './presentation';
import { CatalogSettingsLinks } from './settings-links';
export function AdminAccess({ children }: { children: ReactNode }) {
  const owner = useCatalogOwner(),
    me = useMeQuery(),
    t = useTranslations('catalog');
  if (!owner) return <SessionPending />;
  if (me.isError) return <Failure error={me.error} retry={() => void me.refetch()} />;
  if (me.isPending) return <Loading />;
  if (me.data.id !== owner || me.data.role !== 'ADMIN')
    return (
      <section className="grid gap-4">
        <h1 className="text-2xl font-semibold">{t('denied')}</h1>
        <Link prefetch className="underline" href={APP_ROUTES.SETTINGS_PREFERENCES}>
          {t('back')}
        </Link>
      </section>
    );
  return (
    <>
      <CatalogSettingsLinks />
      {children}
    </>
  );
}
