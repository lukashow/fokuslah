'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PresetKind } from '@fokuslah/shared';
import { availablePresetKinds } from '../available-preset-kinds';
import type { Preset } from '@fokuslah/schemas';
import { Badge, Surface, PillButton } from '@/components/design';
import { CatalogHeading, Failure, Loading, rowClass } from '@/components/catalog/presentation';
import { PresetName } from '@/components/catalog/form-fields';
import { usePresetList, useDeletePreset } from '../api/presets';
import { PresetEditor } from './preset-editor';
export function AdminPresets() {
  const t = useTranslations('catalog'),
    list = usePresetList(),
    remove = useDeletePreset();
  const [kind, setKind] = useState<PresetKind>('DISTRACTION_SITES'),
    [editor, setEditor] = useState<Preset | 'new' | null>(null);
  const rows = list.data?.filter((p) => p.kind === kind);
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5">
      <CatalogHeading
        eyebrow={t('admin')}
        title={t('presets.title')}
        description={t('presets.description')}
        icon="list-check"
        variant="sage"
      />
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <Failure error={list.error} retry={() => void list.refetch()} />
      ) : (
        <>
          <div role="group" aria-label={t('presets.kinds')} className="flex flex-wrap gap-2">
            {availablePresetKinds().map((k) => (
              <PillButton
                key={k}
                size="sm"
                variant={k === kind ? 'primary' : 'outline'}
                aria-pressed={k === kind}
                onClick={() => {
                  setKind(k);
                  setEditor(null);
                  remove.reset();
                }}
              >
                {t('kinds.' + k)}
              </PillButton>
            ))}
          </div>
          {editor && (
            <PresetEditor
              key={editor === 'new' ? kind : editor.id}
              kind={kind}
              {...(editor === 'new' ? {} : { preset: editor })}
              close={() => setEditor(null)}
            />
          )}
          <Surface>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">{t('kinds.' + kind)}</h2>
              <PillButton disabled={editor !== null} onClick={() => setEditor('new')}>
                {t('presets.add')}
              </PillButton>
            </div>
            {rows?.length ? (
              <ul>
                {rows.map((p) => (
                  <li className={rowClass} key={p.id}>
                    <div className="grid min-w-0 gap-1">
                      <strong className="break-words">
                        <PresetName preset={p} />
                      </strong>
                      <p className="text-sm text-muted-foreground">
                        {t('presets.summary', { items: p.items.length, order: p.sortOrder })}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={p.isActive ? 'sage' : 'neutral'}>
                        {t(p.isActive ? 'active' : 'inactive')}
                      </Badge>
                      <PillButton
                        variant="outline"
                        size="sm"
                        aria-label={t('editItem', { name: p.key })}
                        disabled={!!editor}
                        onClick={() => setEditor(p)}
                      >
                        {t('edit')}
                      </PillButton>
                      {!p.isActive && (
                        <PillButton
                          variant="outline"
                          size="sm"
                          disabled={remove.isPending || !!editor}
                          aria-label={t('deleteItem', { name: p.key })}
                          onClick={() => remove.mutate(p.id)}
                        >
                          {t('remove')}
                        </PillButton>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t('presets.empty')}</p>
            )}
            <Failure error={remove.error} />
          </Surface>
        </>
      )}
    </div>
  );
}
