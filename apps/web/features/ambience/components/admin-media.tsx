'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { MediaAsset } from '@fokuslah/schemas';
import { Badge, Surface, PillButton } from '@/components/design';
import { CatalogHeading, Failure, Loading, rowClass } from '@/components/catalog/presentation';
import { useMediaAssetList } from '../api/media';
import { MediaEditor } from './media-editor';
export function AdminMedia() {
  const list = useMediaAssetList(),
    t = useTranslations('catalog');
  const [editor, setEditor] = useState<MediaAsset | 'new' | null>(null);
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5">
      <CatalogHeading
        eyebrow={t('admin')}
        title={t('media.title')}
        description={t('media.description')}
        icon="music"
        variant="sky"
      />
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <Failure error={list.error} retry={() => void list.refetch()} />
      ) : (
        <>
          {editor && (
            <MediaEditor
              key={editor === 'new' ? 'new' : editor.id}
              {...(editor === 'new' ? {} : { asset: editor })}
              close={() => setEditor(null)}
            />
          )}
          <Surface>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">{t('media.list')}</h2>
              <PillButton disabled={!!editor} onClick={() => setEditor('new')}>
                {t('media.add')}
              </PillButton>
            </div>
            {list.data.length ? (
              <ul>
                {list.data.map((asset) => (
                  <li className={rowClass} key={asset.id}>
                    <div className="grid min-w-0 gap-1">
                      <strong className="break-words">{asset.title}</strong>
                      <p className="text-sm text-muted-foreground">
                        {t('media.meta', {
                          kind: t('mediaKinds.' + asset.kind),
                          source: t('mediaSources.' + asset.source),
                          order: asset.sortOrder,
                        })}
                      </p>
                      <p className="break-words text-sm text-muted-foreground">
                        {[asset.license, asset.attribution].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={asset.isActive ? 'sage' : 'neutral'}>
                        {t(asset.isActive ? 'active' : 'inactive')}
                      </Badge>
                      <PillButton
                        size="sm"
                        variant="outline"
                        disabled={!!editor}
                        aria-label={t('editItem', { name: asset.title })}
                        onClick={() => setEditor(asset)}
                      >
                        {t('edit')}
                      </PillButton>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t('media.empty')}</p>
            )}
          </Surface>
        </>
      )}
    </div>
  );
}
