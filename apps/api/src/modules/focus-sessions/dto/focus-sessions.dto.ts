import {
  ActiveFocusSessionSchema,
  AdvanceFocusSessionSchema,
  AutoPauseFocusSessionSchema,
  AutoResumeFocusSessionSchema,
  ClaimHostSchema,
  EndFocusSessionSchema,
  ExtendFocusSessionSchema,
  FocusSessionDetailSchema,
  FocusSessionListQuerySchema,
  FocusSessionListSchema,
  FocusSessionStateSchema,
  IdParamSchema,
  SetCurrentTaskSchema,
  SessionConnectionQuerySchema,
  SessionSummarySchema,
  SetSessionTasksSchema,
  StartFocusSessionSchema,
  UpsertDistractionEventsResultSchema,
  UpsertDistractionEventsSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class StartFocusSessionDto extends createZodDto(StartFocusSessionSchema) {}
export class AdvanceFocusSessionDto extends createZodDto(AdvanceFocusSessionSchema) {}
export class ExtendFocusSessionDto extends createZodDto(ExtendFocusSessionSchema) {}
export class EndFocusSessionDto extends createZodDto(EndFocusSessionSchema) {}
export class SetSessionTasksDto extends createZodDto(SetSessionTasksSchema) {}
export class SetCurrentTaskDto extends createZodDto(SetCurrentTaskSchema) {}
export class ClaimHostDto extends createZodDto(ClaimHostSchema) {}
export class AutoPauseFocusSessionDto extends createZodDto(AutoPauseFocusSessionSchema) {}
export class AutoResumeFocusSessionDto extends createZodDto(AutoResumeFocusSessionSchema) {}
export class UpsertDistractionEventsDto extends createZodDto(UpsertDistractionEventsSchema) {}
export class FocusSessionListQueryDto extends createZodDto(FocusSessionListQuerySchema) {}
export class SessionConnectionQueryDto extends createZodDto(SessionConnectionQuerySchema) {}
export class FocusSessionStateDto extends createZodDto(FocusSessionStateSchema) {}
export class ActiveFocusSessionDto extends createZodDto(ActiveFocusSessionSchema) {}
export class FocusSessionListDto extends createZodDto(FocusSessionListSchema) {}
export class FocusSessionDetailDto extends createZodDto(FocusSessionDetailSchema) {}
export class SessionSummaryDto extends createZodDto(SessionSummarySchema) {}
export class UpsertDistractionEventsResultDto extends createZodDto(
  UpsertDistractionEventsResultSchema,
) {}
export class FocusSessionIdParamDto extends createZodDto(IdParamSchema) {}
