import { MEDIA_KINDS, MEDIA_SOURCES, normalizeYoutubeVideoId } from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

const kind = z.enum(MEDIA_KINDS),
  source = z.enum(MEDIA_SOURCES);
const title = z.string().trim().min(1),
  license = z.string().trim().min(1);
const attribution = z.string().trim().nullable();
export const MediaAssetSchema = z.object({
  id: z.uuid(),
  kind,
  source,
  title,
  url: z.string(),
  license,
  attribution,
  isActive: z.boolean(),
  sortOrder: z.int32(),
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});
export const MediaAssetListSchema = z.array(MediaAssetSchema);
export const MediaAssetQuerySchema = z.strictObject({ kind: z.enum(MEDIA_KINDS).optional() });
export type MediaAssetQuery = z.infer<typeof MediaAssetQuerySchema>;
const metadata = {
  title,
  license,
  attribution: attribution.optional(),
  sortOrder: z.int32().optional(),
  isActive: z.boolean().optional(),
};
export const CreateMediaAssetSchema = z
  .strictObject({ kind, source, url: z.string().trim().min(1), ...metadata })
  .refine(
    (v) =>
      v.source === 'STATIC'
        ? v.url.startsWith('/media/')
        : v.source === 'STREAM'
          ? v.url.startsWith('https://')
          : v.kind === 'BACKGROUND_VIDEO' && normalizeYoutubeVideoId(v.url) !== null,
    { path: ['url'], message: 'Invalid media source' },
  );
export const UpdateMediaAssetSchema = z
  .strictObject(metadata)
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export type MediaAsset = z.output<typeof MediaAssetSchema>;
export type CreateMediaAssetInput = z.output<typeof CreateMediaAssetSchema>;
export type UpdateMediaAssetInput = z.output<typeof UpdateMediaAssetSchema>;
