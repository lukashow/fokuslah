'use client';
import {
  MediaAssetSchema,
  type CreateMediaAssetInput,
  type UpdateMediaAssetInput,
} from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { useCatalogList, useCatalogWrite, result, wireDates } from '@/lib/catalog-query';

export function useMediaAssetList() {
  return useCatalogList('media', async () =>
    MediaAssetSchema.extend(wireDates)
      .array()
      .parse(await result(api.GET('/admin/media-assets', {}))),
  );
}
export function useCreateMediaAsset() {
  return useCatalogWrite((body: CreateMediaAssetInput) =>
    result(api.POST('/admin/media-assets', { body })),
  );
}
export function useUpdateMediaAsset() {
  return useCatalogWrite(({ id, body }: { id: string; body: UpdateMediaAssetInput }) =>
    result(api.PATCH('/admin/media-assets/{id}', { params: { path: { id } }, body })),
  );
}
