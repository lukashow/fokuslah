'use client';
import { useId, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { DISTRACTION_TARGET_MAX, WEB_ALLOWLIST_MAX } from '@fokuslah/shared';
import { Surface } from '@/components/design';
import { Failure, Loading } from '@/components/catalog/presentation';
import { useCatalogOwner } from '@/lib/catalog-query';
import {
  useDistractionTargetList,
  useCreateDistractionTarget,
  useCopyPreset,
} from '@/features/screen-monitoring/api/distractions';
import { useWebAllowlist, useAddAllowedDomain, useCopyAllowedSites } from './list-api';
import { DomainForm, SitePresetPicker } from './components/list-actions';
import { AllowedSiteRow, TargetSiteRow } from './components/list-rows';

function ListPanel({ allow, children }: { allow?: boolean; children: ReactNode }) {
  const id = useId(),
    t = useTranslations('blockingLists');
  return (
    <section aria-labelledby={id}>
      <Surface className="grid gap-4">
        <div className="grid gap-1">
          <h2 id={id} className="text-xl font-semibold tracking-tight">
            {t(allow ? 'allowTitle' : 'blockTitle')}
          </h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            {t(allow ? 'allowHint' : 'blockHint')}
          </p>
        </div>
        {children}
      </Surface>
    </section>
  );
}
function DistractionSites() {
  const t = useTranslations('blockingLists');
  const list = useDistractionTargetList(),
    add = useCreateDistractionTarget(),
    copy = useCopyPreset();
  const sites = list.data?.filter((target) => target.type === 'DOMAIN') ?? [];
  // The cap counts all of the owner's targets, not just the browser-applicable rows.
  const full = (list.data?.length ?? 0) >= DISTRACTION_TARGET_MAX;
  return (
    <ListPanel>
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <Failure error={list.error} retry={() => void list.refetch()} />
      ) : (
        <>
          {full && <p role="status">{t('full')}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <DomainForm
              full={full}
              pending={add.isPending}
              error={add.error}
              apply={(domain) =>
                add.mutateAsync({ type: 'DOMAIN', value: domain, category: 'OTHER' })
              }
            />
            <SitePresetPicker
              kind="DISTRACTION_SITES"
              full={full}
              pending={copy.isPending}
              error={copy.error}
              apply={copy.mutateAsync}
            />
          </div>
          {sites.length ? (
            <ul>
              {sites.map((site) => (
                <TargetSiteRow key={site.id} site={site} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t('empty')}</p>
          )}
        </>
      )}
    </ListPanel>
  );
}
function AllowedSites() {
  const t = useTranslations('blockingLists');
  const list = useWebAllowlist(),
    add = useAddAllowedDomain(),
    copy = useCopyAllowedSites();
  const full = (list.data?.length ?? 0) >= WEB_ALLOWLIST_MAX;
  return (
    <ListPanel allow>
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <Failure error={list.error} retry={() => void list.refetch()} />
      ) : (
        <>
          {full && <p role="status">{t('full')}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <DomainForm
              full={full}
              pending={add.isPending}
              error={add.error}
              apply={add.mutateAsync}
            />
            <SitePresetPicker
              kind="ALLOWLIST_SITES"
              full={full}
              pending={copy.isPending}
              error={copy.error}
              apply={copy.mutateAsync}
            />
          </div>
          {list.data.length ? (
            <ul>
              {list.data.map((site) => (
                <AllowedSiteRow key={site.id} site={site} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t('empty')}</p>
          )}
        </>
      )}
    </ListPanel>
  );
}
export function BlockingLists() {
  const owner = useCatalogOwner();
  return owner ? (
    <div key={owner} className="grid gap-4">
      <DistractionSites />
      <AllowedSites />
    </div>
  ) : null;
}
