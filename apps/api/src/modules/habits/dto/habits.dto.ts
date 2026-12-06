import {
  CreateHabitCheckInSchema,
  CreateHabitSchema,
  HabitCheckInQuerySchema,
  HabitCheckInSchema,
  HabitListQuerySchema,
  HabitPlanRequestSchema,
  HabitPlanSchema,
  HabitWithStatsSchema,
  IdParamSchema,
  UpdateHabitSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class HabitListQueryDto extends createZodDto(HabitListQuerySchema) {}
export class CreateHabitDto extends createZodDto(CreateHabitSchema) {}
export class UpdateHabitDto extends createZodDto(UpdateHabitSchema) {}
export class HabitWithStatsDto extends createZodDto(HabitWithStatsSchema) {}
export class HabitPlanRequestDto extends createZodDto(HabitPlanRequestSchema) {}
export class HabitPlanDto extends createZodDto(HabitPlanSchema) {}
export class HabitCheckInDto extends createZodDto(HabitCheckInSchema) {}
export class CreateHabitCheckInDto extends createZodDto(CreateHabitCheckInSchema) {}
export class HabitCheckInQueryDto extends createZodDto(HabitCheckInQuerySchema) {}
export class HabitIdParamDto extends createZodDto(IdParamSchema) {}
export class HabitCheckInDateParamDto extends createZodDto(
  IdParamSchema.extend({ date: HabitCheckInQuerySchema.shape.from }),
) {}
