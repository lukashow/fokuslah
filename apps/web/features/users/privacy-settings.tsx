'use client';

import { pillButtonClasses } from '@/components/design/pill-button';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Link } from '@/i18n/navigation';
import type { DataExport } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';
import { PillButton, Surface, SkeletonRows } from '@/components/design';
import { api } from '@/lib/api-client';
import { useAuthStore } from '@/providers/auth-provider';
import { useMeQuery, userKeys } from './hooks';

export function PrivacySettings() {
  const t = useTranslations('settings.privacy');
  const me = useMeQuery();
  const token = useAuthStore(({ session }) => session?.accessToken);
  const queries = useQueryClient();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const exportsQuery = useQuery({
    enabled: Boolean(token),
    queryKey: ['users', 'exports'],
    queryFn: async () => {
      const { data, error } = await api.GET('/users/me/exports', {});
      if (error || !data) throw new Error('EXPORT_LIST_FAILED');
      return data as unknown as DataExport[];
    },
  });

  const invalidate = () => {
    void queries.invalidateQueries({ queryKey: userKeys.me });
    void queries.invalidateQueries({ queryKey: ['users', 'exports'] });
  };
  const requestDeletion = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/users/me/deletion', { body: { password } });
      if (error) throw new Error(error.code ?? 'DELETION_FAILED');
      return data;
    },
    onSuccess: () => {
      setPassword('');
      setError(null);
      invalidate();
    },
    onError: (reason) => setError(reason instanceof Error ? reason.message : 'DELETION_FAILED'),
  });
  const cancelDeletion = useMutation({
    mutationFn: async () => {
      const { error } = await api.DELETE('/users/me/deletion', {});
      if (error) throw new Error(error.code ?? 'CANCEL_FAILED');
    },
    onSuccess: invalidate,
    onError: (reason) => setError(reason instanceof Error ? reason.message : 'CANCEL_FAILED'),
  });
  const createExport = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/users/me/exports', {});
      if (error) throw new Error(error.code ?? 'EXPORT_FAILED');
      return data;
    },
    onSuccess: invalidate,
    onError: (reason) => setError(reason instanceof Error ? reason.message : 'EXPORT_FAILED'),
  });
  const download = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await api.GET('/users/me/exports/{id}/download', {
        params: { path: { id } },
      });
      if (error || !data) throw new Error(error?.code ?? 'DOWNLOAD_FAILED');
      const url = URL.createObjectURL(data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `fokuslah-export-${id}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    },
    onError: (reason) => setError(reason instanceof Error ? reason.message : 'DOWNLOAD_FAILED'),
  });

  const pending = me.data?.status === 'PENDING_DELETION';

  return (
    <section
      id="privacy-and-data"
      tabIndex={-1}
      aria-labelledby="privacy-and-data-title"
      className="grid scroll-mt-6 gap-4"
    >
      <header>
        <h2 id="privacy-and-data-title" className="text-lg font-medium">
          {t('title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('body')}</p>
      </header>
      <Surface className="flex flex-col gap-3" data-testid="privacy-export">
        <h3 className="text-base font-medium tracking-tight">{t('exportTitle')}</h3>
        <p className="text-sm text-muted-foreground">{t('exportBody')}</p>
        <PillButton
          size="sm"
          className="w-fit"
          disabled={createExport.isPending}
          onClick={() => createExport.mutate()}
        >
          <Icon name="download" className="size-4" />
          {createExport.isPending ? t('exporting') : t('exportAction')}
        </PillButton>
        {exportsQuery.isLoading ? <SkeletonRows count={2} /> : null}
        {exportsQuery.data?.length ? (
          <ul className="grid gap-2">
            {exportsQuery.data.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {new Date(item.createdAt).toLocaleString()} · {item.status}
                </span>
                {item.status === 'READY' ? (
                  <button
                    type="button"
                    className={pillButtonClasses({
                      variant: 'outline',
                      size: 'sm',
                      className: 'rounded-lg',
                    })}
                    onClick={() => download.mutate(item.id)}
                  >
                    {t('download')}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </Surface>

      <Surface className="flex flex-col gap-3" data-testid="privacy-deletion">
        <h3 className="text-base font-medium tracking-tight">{t('deleteTitle')}</h3>
        {pending ? (
          <>
            <p className="text-sm text-muted-foreground">{t('deletePending')}</p>
            <PillButton
              size="sm"
              className="w-fit"
              disabled={cancelDeletion.isPending}
              onClick={() => cancelDeletion.mutate()}
            >
              {t('cancelDeletion')}
            </PillButton>
          </>
        ) : me.data?.firebaseSignIn && !me.data.legacyPasswordSignIn ? (
          <>
            <p className="text-sm text-muted-foreground">{t('confirmSignInBody')}</p>
            <Link
              href={APP_ROUTES.LOGIN + '?reauth=delete'}
              className={pillButtonClasses({
                variant: 'outline',
                size: 'sm',
                className: 'w-fit rounded-lg',
              })}
            >
              {t('confirmSignIn')}
            </Link>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{t('deleteBody')}</p>
            <label className="flex max-w-sm flex-col gap-1 text-xs font-medium text-muted-foreground">
              {t('password')}
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="rounded-control border border-black/10 bg-white/80 px-3 py-2 text-sm dark:border-white/15 dark:bg-white/10"
              />
            </label>
            <PillButton
              size="sm"
              variant="outline"
              className="w-fit"
              disabled={!password || requestDeletion.isPending}
              onClick={() => requestDeletion.mutate()}
            >
              {t('deleteAction')}
            </PillButton>
          </>
        )}
        {error ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t.has(`errors.${error}`) ? t(`errors.${error}`) : t('error')}
          </p>
        ) : null}
      </Surface>
    </section>
  );
}
