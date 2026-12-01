'use client';
import { PresetSchema, type CreatePresetInput, type UpdatePresetInput } from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { useCatalogList, useCatalogWrite, result, wireDates } from '@/lib/catalog-query';

export function usePresetList() {
  return useCatalogList('presets', async () =>
    PresetSchema.extend(wireDates)
      .array()
      .parse(await result(api.GET('/admin/presets', {}))),
  );
}
export function useCreatePreset() {
  return useCatalogWrite((body: CreatePresetInput) => result(api.POST('/admin/presets', { body })));
}
export function useUpdatePreset() {
  return useCatalogWrite(({ id, body }: { id: string; body: UpdatePresetInput }) =>
    result(api.PATCH('/admin/presets/{id}', { params: { path: { id } }, body })),
  );
}
export function useDeletePreset() {
  return useCatalogWrite((id: string) =>
    result(api.DELETE('/admin/presets/{id}', { params: { path: { id } } })),
  );
}
