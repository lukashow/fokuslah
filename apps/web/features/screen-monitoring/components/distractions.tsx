'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CreateDistractionTargetSchema,
  type CreateDistractionTargetInput,
  type DistractionTarget,
} from '@fokuslah/schemas';
import {
  DISTRACTION_TARGET_TYPES,
  DISTRACTION_TARGET_MAX,
  DISTRACTION_CATEGORIES,
} from '@fokuslah/shared';
import { Badge, Surface, PillButton } from '@/components/design';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@fokuslah/ui';
import { SettingsSection } from '@/components/layout/settings-section';
import {
  Failure,
  Field,
  fieldClass,
  Loading,
  rowClass,
  SessionPending,
} from '@/components/catalog/presentation';
import { Invalid, PresetName } from '@/components/catalog/form-fields';
import { useCatalogOwner } from '@/lib/catalog-query';
import { invalidFields } from '@/lib/catalog-validation';
import {
  useDistractionTargetList,
  useCreateDistractionTarget,
  useUpdateDistractionTarget,
  useDeleteDistractionTarget,
  useCopyPreset,
  useTargetPresets,
} from '../api/distractions';

function AddTarget({ full }: { full: boolean }) {
  const t = useTranslations('catalog'),
    add = useCreateDistractionTarget();
  const form = useForm<CreateDistractionTargetInput>({
    resolver: zodResolver(CreateDistractionTargetSchema),
    defaultValues: { type: 'DOMAIN', category: 'OTHER', value: '' },
  });
  const typeValue = form.watch('type');
  const categoryValue = form.watch('category');
  return (
    <Surface className="grid content-start gap-4">
      <h2 className="text-xl font-semibold">{t('targets.add')}</h2>
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit((body) =>
          add.mutate(body, {
            onSuccess: () => form.resetField('value'),
            onError: (error) => {
              for (const field of invalidFields(error, ['type', 'value', 'category'] as const))
                form.setError(field, { type: 'server' });
            },
          }),
        )}
      >
        <Field label={t('targets.type')}>
          <Select value={typeValue} onValueChange={(value) => form.setValue('type', value as CreateDistractionTargetInput['type'])}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DISTRACTION_TARGET_TYPES.map((k) => (
                <SelectItem key={k} value={k}>
                  {t('type.' + k)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t('targets.value')}>
          <input
            className={fieldClass}
            {...form.register('value')}
            aria-invalid={!!form.formState.errors.value}
            autoComplete="off"
            required
          />
        </Field>
        <Invalid show={form.formState.errors.value} />
        <Field label={t('categoryLabel')}>
          <Select
            value={categoryValue}
            onValueChange={(value) =>
              form.setValue('category', value as CreateDistractionTargetInput['category'])
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DISTRACTION_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {t('category.' + c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Failure error={add.error} />
        <PillButton className="justify-self-start" type="submit" disabled={full || add.isPending}>
          {t(add.isPending ? 'saving' : 'targets.add')}
        </PillButton>
      </form>
    </Surface>
  );
}
function TargetRow({ target }: { target: DistractionTarget }) {
  const t = useTranslations('catalog'),
    update = useUpdateDistractionTarget(),
    remove = useDeleteDistractionTarget();
  return (
    <li className={rowClass}>
      <div className="grid min-w-0 gap-1">
        <strong className="break-all">{target.value}</strong>
        <Badge className="w-fit" variant="sky">
          {t('type.' + target.type)}
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={target.category}
          disabled={update.isPending || remove.isPending}
          onValueChange={(value) => {
            const category = DISTRACTION_CATEGORIES.find((k) => k === value);
            if (category) update.mutate({ id: target.id, body: { category } });
          }}
        >
          <SelectTrigger className="w-auto" aria-label={t('targets.editCategory', { value: target.value })}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DISTRACTION_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {t('category.' + c)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <PillButton
          variant="outline"
          size="sm"
          disabled={remove.isPending || update.isPending}
          aria-label={t('targets.remove', { value: target.value })}
          onClick={() => remove.mutate(target.id)}
        >
          {t('remove')}
        </PillButton>
      </div>
      <Failure error={update.error || remove.error} />
    </li>
  );
}
function PresetChoices({ full }: { full: boolean }) {
  const t = useTranslations('catalog'),
    presets = useTargetPresets(),
    copy = useCopyPreset();
  const [selected, setSelected] = useState('');
  const chosen = presets.data?.find((p) => p.id === selected);
  return (
    <Surface className="grid content-start gap-4">
      <h2 className="text-xl font-semibold">{t('targets.copyTitle')}</h2>
      <p className="text-sm text-muted-foreground">{t('targets.copyHint')}</p>
      {presets.isPending ? (
        <Loading />
      ) : presets.isError ? (
        <Failure error={presets.error} retry={() => void presets.refetch()} />
      ) : !presets.data.length ? (
        <p>{t('targets.noPresets')}</p>
      ) : (
        <>
          <Field label={t('targets.preset')}>
            <Select
              value={selected}
              onValueChange={(value) => {
                copy.reset();
                setSelected(value);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder={t('choose')} />
              </SelectTrigger>
              <SelectContent>
                {presets.data.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    <PresetName preset={p} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {chosen && (
            <p className="max-h-24 overflow-auto break-words text-sm text-muted-foreground">
              {chosen.items.join(', ')}
            </p>
          )}
          <PillButton
            disabled={!chosen || full || copy.isPending}
            className="justify-self-start"
            variant="secondary"
            onClick={() => chosen && copy.mutate(chosen.id)}
          >
            {t(copy.isPending ? 'saving' : 'targets.copy')}
          </PillButton>
          {copy.isSuccess && <p role="status">{t('saved')}</p>}
          <Failure error={copy.error} />
        </>
      )}
    </Surface>
  );
}
export function Distractions() {
  const owner = useCatalogOwner(),
    targets = useDistractionTargetList(),
    t = useTranslations('catalog');
  const full = (targets.data?.length ?? 0) >= DISTRACTION_TARGET_MAX;
  return (
    <SettingsSection title={t('targets.title')} description={t('targets.description')}>
      {!owner ? (
        <SessionPending />
      ) : targets.isPending ? (
        <Loading />
      ) : targets.isError ? (
        <Failure error={targets.error} retry={() => void targets.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <AddTarget full={full} />
            <PresetChoices full={full} />
          </div>
          <Surface>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">{t('targets.list')}</h2>
              <Badge>
                {t('targets.count', { count: targets.data.length, max: DISTRACTION_TARGET_MAX })}
              </Badge>
            </div>
            {targets.data.length ? (
              <ul>
                {targets.data.map((target) => (
                  <TargetRow key={target.id} target={target} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t('targets.empty')}</p>
            )}
          </Surface>
        </>
      )}
    </SettingsSection>
  );
}
