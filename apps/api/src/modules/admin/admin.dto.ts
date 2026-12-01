import { createZodDto } from 'nestjs-zod';
import {
  IdParamSchema,
  CreatePresetSchema,
  UpdatePresetSchema,
  PresetSchema,
  PresetListSchema,
  PresetListQuerySchema,
  CreateMediaAssetSchema,
  UpdateMediaAssetSchema,
  MediaAssetSchema,
  MediaAssetListSchema,
} from '@fokuslah/schemas';
export class CatalogIdDto extends createZodDto(IdParamSchema) {}
export class AdminCreatePresetDto extends createZodDto(CreatePresetSchema) {}
export class AdminUpdatePresetDto extends createZodDto(UpdatePresetSchema) {}
export class AdminPresetDto extends createZodDto(PresetSchema) {}
export class AdminPresetListDto extends createZodDto(PresetListSchema) {}
export class AdminPresetQueryDto extends createZodDto(PresetListQuerySchema) {}
export class AdminCreateMediaAssetDto extends createZodDto(CreateMediaAssetSchema) {}
export class AdminUpdateMediaAssetDto extends createZodDto(UpdateMediaAssetSchema) {}
export class AdminMediaAssetDto extends createZodDto(MediaAssetSchema) {}
export class AdminMediaAssetListDto extends createZodDto(MediaAssetListSchema) {}
