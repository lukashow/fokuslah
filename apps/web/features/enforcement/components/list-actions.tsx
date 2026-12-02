'use client';
import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CreateWebAllowlistEntrySchema,
  type CreateWebAllowlistEntryInput,
} from '@fokuslah/schemas';
import { isApiError } from '@fokuslah/sdk';
import { normalizeRegistrableDomain } from '@fokuslah/shared';
import { PillButton } from '@/components/design';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@fokuslah/ui';
import { Failure, Field, fieldClass, Loading } from '@/components/catalog/presentation';
import { PresetName } from '@/components/catalog/form-fields';
import { invalidFields } from '@/lib/catalog-validation';
import { useSitePresets, type SitePresetKind } from '../list-api';

export function ListFailure({ error }: { error: unknown }) {
  const t = useTranslations('blockingLists');
  const code = isApiError(error) ? error.error.code : null;
  return code === 'ALLOWLIST_ENTRY_EXISTS' || code === 'ALLOWLIST_LIMIT' ? (
    <p role="alert" className="text-sm font-medium">
      {t(code === 'ALLOWLIST_LIMIT' ? 'full' : 'exists')}
    </p>
  ) : (
    <Failure error={error} />
  );
}

type Write = {
  apply: (value: string) => Promise<unknown>;
  error: unknown;
  pending: boolean;
  full: boolean;
};
export function DomainForm({ apply, error, pending, full }: Write) {
  const t = useTranslations('blockingLists'),
    common = useTranslations('catalog'),
    id = useId();
  const form = useForm<CreateWebAllowlistEntryInput>({
    resolver: zodResolver(CreateWebAllowlistEntrySchema),
    defaultValues: { domain: '' },
  });
  const invalid = Boolean(form.formState.errors.domain);
  return (
    <form
      className="grid gap-2"
      onSubmit={form.handleSubmit(async ({ domain }) => {
        // Never send a pasted path, query or fragment, even to the first-party API.
        const value = normalizeRegistrableDomain(domain);
        if (!value) return form.setError('domain', { type: 'validate' });
        try {
          await apply(value);
          form.reset();
        } catch (failure) {
          // Target CRUD calls this field "value", allowlist CRUD calls it "domain".
          if (invalidFields(failure, ['domain', 'value'] as const).length)
            form.setError('domain', { type: 'server' });
        }
      })}
    >
      <Field label={t('domain')}>
        <input
          className={fieldClass}
          {...form.register('domain')}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          required
          aria-invalid={invalid}
          aria-describedby={invalid ? id : undefined}
          disabled={pending || full}
        />
      </Field>
      {invalid && (
        <p id={id} role="alert" className="text-sm">
          {t('invalidDomain')}
        </p>
      )}
      <PillButton type="submit" className="justify-self-start" disabled={pending || full}>
        {pending ? common('saving') : t('add')}
      </PillButton>
      <ListFailure error={error} />
    </form>
  );
}

export function SitePresetPicker({
  kind,
  full,
  pending,
  error,
  apply,
}: Write & { kind: SitePresetKind }) {
  const t = useTranslations('catalog');
  const presets = useSitePresets(kind),
    [selected, select] = useState(''),
    [saved, setSaved] = useState(false);
  const preset = presets.data?.find((p) => p.id === selected);
  if (presets.isPending) return <Loading />;
  if (presets.isError)
    return <Failure error={presets.error} retry={() => void presets.refetch()} />;
  if (!presets.data.length)
    return <p className="text-sm text-muted-foreground">{t('targets.noPresets')}</p>;
  return (
    <div className="grid content-start gap-2">
      <Field label={t('targets.preset')}>
        <Select
          value={preset?.id ?? ''}
          disabled={pending || full}
          onValueChange={(value) => {
            select(value);
            setSaved(false);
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
      {preset && (
        <p className="max-h-24 overflow-auto break-words text-sm text-muted-foreground">
          {preset.items.join(', ')}
        </p>
      )}
      <PillButton
        type="button"
        variant="secondary"
        className="justify-self-start"
        disabled={!preset || pending || full}
        onClick={() => {
          if (preset) {
            setSaved(false);
            void apply(preset.id).then(
              () => setSaved(true),
              () => setSaved(false),
            );
          }
        }}
      >
        {t(pending ? 'saving' : 'targets.copy')}
      </PillButton>
      {saved && (
        <p role="status" className="text-sm">
          {t('saved')}
        </p>
      )}
      <ListFailure error={error} />
    </div>
  );
}
