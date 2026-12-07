'use client';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CreateMediaAssetSchema,
  type CreateMediaAssetInput,
  type MediaAsset,
} from '@fokuslah/schemas';
import { PillButton, Surface } from '@/components/design';
import { Checkbox, NumberInput } from '@fokuslah/ui';
import { Field, Failure, fieldClass } from '@/components/catalog/presentation';
import { Invalid } from '@/components/catalog/form-fields';
import { invalidFields } from '@/lib/catalog-validation';
import { useCreateMediaAsset, useUpdateMediaAsset } from '../api/media';
export function MediaEditor({ asset, close }: { asset?: MediaAsset; close: () => void }) {
  const t = useTranslations('catalog'),
    create = useCreateMediaAsset(),
    update = useUpdateMediaAsset();
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    formState: { errors },
  } = useForm<CreateMediaAssetInput>({
    resolver: zodResolver(CreateMediaAssetSchema),
    defaultValues: {
      kind: asset?.kind ?? 'BACKGROUND_VIDEO',
      source: asset?.source ?? 'YOUTUBE',
      title: asset?.title ?? '',
      url: asset?.url ?? '',
      license: asset?.license ?? '',
      attribution: asset?.attribution ?? null,
      isActive: asset?.isActive ?? true,
      sortOrder: asset?.sortOrder ?? 0,
    },
  });
  const pending = create.isPending || update.isPending;
  const onError = (error: unknown) => {
    for (const field of invalidFields(error, [
      'title',
      'url',
      'license',
      'attribution',
      'sortOrder',
    ] as const))
      setError(field, { type: 'server' });
  };
  return (
    <Surface>
      <h2 className="mb-4 text-xl font-semibold">{t(asset ? 'media.edit' : 'media.add')}</h2>
      <form
        className="grid gap-4"
        onSubmit={handleSubmit((v) => {
          const { kind, source, url, ...body } = v;
          if (asset) update.mutate({ id: asset.id, body }, { onSuccess: close, onError });
          else create.mutate({ kind, source, url, ...body }, { onSuccess: close, onError });
        })}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('media.name')}>
            <input
              className={fieldClass}
              required
              aria-invalid={!!errors.title}
              {...register('title')}
            />
          </Field>
          <Field label={t(asset ? 'media.reference' : 'media.youtube')}>
            <input
              className={fieldClass}
              required
              readOnly={!!asset}
              aria-invalid={!!errors.url}
              {...register('url')}
            />
          </Field>
          <Field label={t('media.license')}>
            <input
              className={fieldClass}
              required
              aria-invalid={!!errors.license}
              {...register('license')}
            />
          </Field>
          <Field label={t('media.attribution')}>
            <input
              className={fieldClass}
              {...register('attribution', { setValueAs: (v) => v || null })}
            />
          </Field>
          <Field label={t('order')}>
            <NumberInput
              className="w-full"
              decrementLabel={t('orderDecrease')}
              incrementLabel={t('orderIncrease')}
              {...register('sortOrder', { valueAsNumber: true })}
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={watch('isActive')}
            onCheckedChange={(value) => setValue('isActive', value === true, { shouldDirty: true })}
          />
          {t('active')}
        </label>
        <Invalid show={Object.keys(errors).length > 0} />
        <Failure error={create.error || update.error} />
        <div className="flex flex-wrap gap-2">
          <PillButton type="submit" disabled={pending}>
            {t(pending ? 'saving' : 'save')}
          </PillButton>
          <PillButton variant="outline" disabled={pending} onClick={close}>
            {t('cancel')}
          </PillButton>
        </div>
      </form>
    </Surface>
  );
}
