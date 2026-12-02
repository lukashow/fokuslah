import {
  CreateHydrationLogSchema,
  HydrationLogSchema,
  HydrationSummaryQuerySchema,
  HydrationSummarySchema,
  IdParamSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class CreateHydrationLogDto extends createZodDto(CreateHydrationLogSchema) {}
export class HydrationLogDto extends createZodDto(HydrationLogSchema) {}
export class HydrationSummaryDto extends createZodDto(HydrationSummarySchema) {}
export class HydrationSummaryQueryDto extends createZodDto(HydrationSummaryQuerySchema) {}
export class HydrationLogIdParamDto extends createZodDto(IdParamSchema) {}
