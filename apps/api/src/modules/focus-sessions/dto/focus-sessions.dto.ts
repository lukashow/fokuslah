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
  GenerateSessionDraftSchema,
  IdParamSchema,
  PickSessionTasksRequestSchema,
  PickSessionTasksResultSchema,
  SessionAiSummarySchema,
  SessionDraftSchema,
  SetCurrentTaskSchema,
  SessionConnectionQuerySchema,
  SessionSummarySchema,
  SetSessionTasksSchema,
  createActiveFocusSessionSchema,
  createFocusSessionDetailSchema,
  createFocusSessionStateSchema,
  createStartFocusSessionSchema,
  UpsertDistractionEventsResultSchema,
  UpsertDistractionEventsSchema,
} from '@fokuslah/schemas';
import { SESSION_TIMER_BOUNDS } from '@fokuslah/shared';
import { createZodDto } from 'nestjs-zod';

/**
 * focus-sessions §11: `E2E_SHORT_TIMERS=1` lowers the focus minimum to one
 * minute for browser tests only. The flag is rejected in production by the
 * environment schema, and OpenAPI generation runs without it.
 */
const shortTimers = ['1', 'true'].includes(process.env.E2E_SHORT_TIMERS ?? '');
const minFocusMinutes = shortTimers ? 1 : SESSION_TIMER_BOUNDS.focusMinutes.min;
const startFocusSessionSchema = createStartFocusSessionSchema(minFocusMinutes);
const focusSessionStateSchema = shortTimers
  ? createFocusSessionStateSchema(minFocusMinutes)
  : FocusSessionStateSchema;
const activeFocusSessionSchema = shortTimers
  ? createActiveFocusSessionSchema(minFocusMinutes)
  : ActiveFocusSessionSchema;
const focusSessionDetailSchema = shortTimers
  ? createFocusSessionDetailSchema(minFocusMinutes)
  : FocusSessionDetailSchema;

export class StartFocusSessionDto extends createZodDto(startFocusSessionSchema) {}
export class GenerateSessionDraftDto extends createZodDto(GenerateSessionDraftSchema) {}
export class SessionDraftDto extends createZodDto(SessionDraftSchema) {}
export class PickSessionTasksRequestDto extends createZodDto(PickSessionTasksRequestSchema) {}
export class PickSessionTasksResultDto extends createZodDto(PickSessionTasksResultSchema) {}
export class SessionAiSummaryDto extends createZodDto(SessionAiSummarySchema) {}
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
export class FocusSessionStateDto extends createZodDto(focusSessionStateSchema) {}
export class ActiveFocusSessionDto extends createZodDto(activeFocusSessionSchema) {}
export class FocusSessionListDto extends createZodDto(FocusSessionListSchema) {}
export class FocusSessionDetailDto extends createZodDto(focusSessionDetailSchema) {}
export class SessionSummaryDto extends createZodDto(SessionSummarySchema) {}
export class UpsertDistractionEventsResultDto extends createZodDto(
  UpsertDistractionEventsResultSchema,
) {}
export class FocusSessionIdParamDto extends createZodDto(IdParamSchema) {}
