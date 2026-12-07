import {
  CreateDistractionTargetSchema,
  CreateDistractionTargetsSchema,
  DistractionTargetSchema,
  FromPresetSchema,
  IdParamSchema,
  PresetListQuerySchema,
  PresetSchema,
  UpdateDistractionTargetSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';
export class DistractionTargetDto extends createZodDto(DistractionTargetSchema) {}
export class CreateDistractionTargetDto extends createZodDto(CreateDistractionTargetSchema) {}
export class CreateDistractionTargetsDto extends createZodDto(CreateDistractionTargetsSchema) {}
export class UpdateDistractionTargetDto extends createZodDto(UpdateDistractionTargetSchema) {}
export class FromPresetDto extends createZodDto(FromPresetSchema) {}
export class TargetIdParamDto extends createZodDto(IdParamSchema) {}
export class PresetDto extends createZodDto(PresetSchema) {}
export class PresetListQueryDto extends createZodDto(PresetListQuerySchema) {}
