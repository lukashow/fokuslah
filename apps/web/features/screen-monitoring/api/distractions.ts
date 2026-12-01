'use client';
import {
  DistractionTargetSchema,
  type CreateDistractionTargetInput,
  type UpdateDistractionTargetInput,
  PresetSchema,
} from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { useCatalogList, useCatalogWrite, result, wireDates } from '@/lib/catalog-query';

export function useDistractionTargetList() {
  return useCatalogList('distractions', async () =>
    DistractionTargetSchema.extend(wireDates)
      .array()
      .parse(await result(api.GET('/distraction-targets', {}))),
  );
}
export function useCreateDistractionTarget() {
  return useCatalogWrite((body: CreateDistractionTargetInput) =>
    result(api.POST('/distraction-targets', { body })),
  );
}
export function useUpdateDistractionTarget() {
  return useCatalogWrite(({ id, body }: { id: string; body: UpdateDistractionTargetInput }) =>
    result(api.PATCH('/distraction-targets/{id}', { params: { path: { id } }, body })),
  );
}
export function useDeleteDistractionTarget() {
  return useCatalogWrite((id: string) =>
    result(api.DELETE('/distraction-targets/{id}', { params: { path: { id } } })),
  );
}
export function useCopyPreset() {
  return useCatalogWrite((presetId: string) =>
    result(api.POST('/distraction-targets/from-preset', { body: { presetId } })),
  );
}
export function useTargetPresets() {
  return useCatalogList('target-presets', async () => {
    const lists = await Promise.all(
      (['DISTRACTION_SITES', 'DISTRACTING_APPS'] as const).map(async (kind) =>
        PresetSchema.extend(wireDates)
          .array()
          .parse(await result(api.GET('/presets', { params: { query: { kind } } }))),
      ),
    );
    return lists.flat();
  });
}
