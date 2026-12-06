import {
  AvailabilityWindowSchema,
  AvailabilityWindowListSchema,
  CalendarEventListSchema,
  CalendarEventSchema,
  CalendarRangeQuerySchema,
  CalendarViewSchema,
  CountdownListSchema,
  CreateCalendarEventSchema,
  CreateFixedBlockSchema,
  CreateFlexibleBlockSchema,
  FixedBlockListSchema,
  FixedBlockSchema,
  FixedCommitmentExtractionResponseSchema,
  FlexibleBlockListSchema,
  FlexibleBlockSchema,
  FlexiblePlacementSchema,
  FreeTimeResponseSchema,
  IdParamSchema,
  ReplaceAvailabilityWindowsSchema,
  CreateTaskBlockSchema,
  TaskBlockSchema,
  UpdateTaskBlockSchema,
  UpdateCalendarEventSchema,
  UpdateFixedBlockSchema,
  UpdateFlexibleBlockSchema,
  UpdateFlexiblePlacementSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class CalendarRangeQueryDto extends createZodDto(CalendarRangeQuerySchema) {}
export class CalendarViewDto extends createZodDto(CalendarViewSchema) {}
export class FreeTimeDto extends createZodDto(FreeTimeResponseSchema) {}
export class CountdownListDto extends createZodDto(CountdownListSchema) {}

export class AvailabilityWindowsDto extends createZodDto(AvailabilityWindowListSchema) {}
export class ReplaceAvailabilityWindowsDto extends createZodDto(ReplaceAvailabilityWindowsSchema) {}
export class AvailabilityWindowDto extends createZodDto(AvailabilityWindowSchema) {}

export class FixedBlockDto extends createZodDto(FixedBlockSchema) {}
export class FixedBlockListDto extends createZodDto(FixedBlockListSchema) {}
export class CreateFixedBlockDto extends createZodDto(CreateFixedBlockSchema) {}
export class UpdateFixedBlockDto extends createZodDto(UpdateFixedBlockSchema) {}
export class FixedCommitmentExtractionResponseDto extends createZodDto(
  FixedCommitmentExtractionResponseSchema,
) {}

export class FlexibleBlockDto extends createZodDto(FlexibleBlockSchema) {}
export class FlexibleBlockListDto extends createZodDto(FlexibleBlockListSchema) {}
export class CreateFlexibleBlockDto extends createZodDto(CreateFlexibleBlockSchema) {}
export class UpdateFlexibleBlockDto extends createZodDto(UpdateFlexibleBlockSchema) {}
export class FlexiblePlacementDto extends createZodDto(FlexiblePlacementSchema) {}
export class UpdateFlexiblePlacementDto extends createZodDto(UpdateFlexiblePlacementSchema) {}

export class CalendarEventDto extends createZodDto(CalendarEventSchema) {}
export class CalendarEventListDto extends createZodDto(CalendarEventListSchema) {}
export class CreateCalendarEventDto extends createZodDto(CreateCalendarEventSchema) {}
export class UpdateCalendarEventDto extends createZodDto(UpdateCalendarEventSchema) {}

export class TaskBlockDto extends createZodDto(TaskBlockSchema) {}
export class CreateTaskBlockDto extends createZodDto(CreateTaskBlockSchema) {}
export class UpdateTaskBlockDto extends createZodDto(UpdateTaskBlockSchema) {}

export class CalendarIdParamDto extends createZodDto(IdParamSchema) {}
