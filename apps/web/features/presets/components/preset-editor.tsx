'use client';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CreatePresetSchema, type CreatePresetInput, type Preset } from '@fokuslah/schemas';
import { DISTRACTION_CATEGORIES, type PresetKind } from '@fokuslah/shared';
import { PillButton, Surface } from '@/components/design';
import {
  Checkbox,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@fokuslah/ui';
import { Field, Failure, fieldClass } from '@/components/catalog/presentation';
import { Invalid } from '@/components/catalog/form-fields';
import { invalidFields } from '@/lib/catalog-validation';
import { useCreatePreset, useUpdatePreset } from '../api/presets';
export function PresetEditor({
  kind,
  preset,
  close,
}: {
  kind: PresetKind;
  preset?: Preset;
  close: () => void;
}) {
  const t = useTranslations('catalog'),
    create = useCreatePreset(),
    update = useUpdatePreset();
  const {
    register,
    setValue,
    watch,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreatePresetInput>({
    resolver: zodResolver(CreatePresetSchema),
    defaultValues: {
      kind,
      key: preset?.key ?? '',
      nameKey: preset?.nameKey ?? '',
      items: preset?.items ?? [],
      category: preset?.category ?? null,
      sortOrder: preset?.sortOrder ?? 0,
      isActive: preset?.isActive ?? true,
    },
  });
  const pending = create.isPending || update.isPending;
  const onError = (error: unknown) => {
    for (const field of invalidFields(error, [
      'key',
      'nameKey',
      'category',
      'items',
      'sortOrder',
    ] as const))
      setError(field, { type: 'server' });
  };
  return (
    <Surface>
      <h2 className="mb-4 text-xl font-semibold">{t(preset ? 'presets.edit' : 'presets.add')}</h2>
      <form
        className="grid gap-4"
        onSubmit={handleSubmit((values) => {
          const { kind, key, ...body } = values;
          if (preset) update.mutate({ id: preset.id, body }, { onSuccess: close, onError });
          else create.mutate({ kind, key, ...body }, { onSuccess: close, onError });
        })}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('presets.key')}>
            <input
              {...register('key')}
              className={fieldClass}
              readOnly={!!preset}
              aria-invalid={!!errors.key}
              required
            />
          </Field>
          <Field label={t('presets.nameKey')}>
            <input
              {...register('nameKey')}
              className={fieldClass}
              aria-invalid={!!errors.nameKey}
              required
            />
          </Field>
          <Field label={t('categoryLabel')}>
            <Select
              value={preset?.category ?? ''}
              onValueChange={(value) =>
                setValue('category', (value || null) as CreatePresetInput['category'], {
                  shouldDirty: true,
                })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t('none')} />
              </SelectTrigger>
              <SelectContent>
                {DISTRACTION_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {t(`category.${c}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t('order')}>
            <NumberInput
              className="w-full"
              decrementLabel={t('orderDecrease')}
              incrementLabel={t('orderIncrease')}
              {...register('sortOrder', { valueAsNumber: true })}
              aria-invalid={!!errors.sortOrder}
            />
          </Field>
        </div>
        <Field label={t('presets.items')}>
          <textarea
            className={fieldClass}
            rows={6}
            defaultValue={preset?.items.join('\n') ?? ''}
            onChange={(e) =>
              setValue(
                'items',
                e.target.value
                  .split(/\r?\n/)
                  .map((s) => s.trim())
                  .filter(Boolean),
                { shouldDirty: true, shouldValidate: true },
              )
            }
            aria-invalid={!!errors.items}
          />
        </Field>
        {errors.items && (
          <p role="alert" className="text-sm text-destructive">
            {t('presets.invalidItems')}
          </p>
        )}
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
