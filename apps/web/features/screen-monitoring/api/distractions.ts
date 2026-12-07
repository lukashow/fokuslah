'use client';
import {
  DistractionTargetSchema,
  type CreateDistractionTargetInput,
  type CreateDistractionTargetsInput,
  type UpdateDistractionTargetInput,
  PresetSchema,
} from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { notifyTargetChange } from '../screen-consent';
import { useCatalogList, useCatalogWrite, result, wireDates } from '@/lib/catalog-query';

export function useDistractionTargetList() {
  return useCatalogList('distractions', async () =>
    DistractionTargetSchema.extend(wireDates)
      .array()
      .parse(await result(api.GET('/distraction-targets', {}))),
  );
}
async function targetWrite<T>(request: Promise<T>) {
  const result = await request;
  notifyTargetChange();
  return result;
}
export function useCreateDistractionTarget() {
  return useCatalogWrite(
    (body: CreateDistractionTargetInput) =>
      targetWrite(result(api.POST('/distraction-targets', { body }))),
    'distractions',
  );
}
export function useCreateDistractionTargets() {
  return useCatalogWrite(
    (targets: CreateDistractionTargetsInput['targets']) =>
      targetWrite(result(api.POST('/distraction-targets/bulk', { body: { targets } }))),
    'distractions',
  );
}
export function useUpdateDistractionTarget() {
  return useCatalogWrite(
    ({ id, body }: { id: string; body: UpdateDistractionTargetInput }) =>
      targetWrite(
        result(api.PATCH('/distraction-targets/{id}', { params: { path: { id } }, body })),
      ),
    'distractions',
  );
}
export function useDeleteDistractionTarget() {
  return useCatalogWrite(
    (id: string) =>
      targetWrite(result(api.DELETE('/distraction-targets/{id}', { params: { path: { id } } }))),
    'distractions',
  );
}
export function useCopyPreset() {
  return useCatalogWrite(
    (presetId: string) =>
      targetWrite(result(api.POST('/distraction-targets/from-preset', { body: { presetId } }))),
    'distractions',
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
