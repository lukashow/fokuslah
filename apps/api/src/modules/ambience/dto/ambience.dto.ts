import { MediaAssetQuerySchema, MediaAssetSchema } from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class MediaAssetQueryDto extends createZodDto(MediaAssetQuerySchema) {}
export class MediaAssetDto extends createZodDto(MediaAssetSchema) {}
