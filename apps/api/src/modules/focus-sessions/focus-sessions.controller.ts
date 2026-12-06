import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { ZodResponse } from 'nestjs-zod';
import type {
  ActiveFocusSessionSchema,
  FocusSessionDetailSchema,
  FocusSessionListSchema,
  FocusSessionStateSchema,
  PickSessionTasksResultSchema,
  SessionAiSummarySchema,
  SessionDraftSchema,
  SessionSummarySchema,
  UpsertDistractionEventsResultSchema,
} from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { FocusSessionsService } from './focus-sessions.service';
import { SessionAiSummaryService } from './session-ai-summary.service';
import { SessionDraftService } from './session-draft.service';
import { SessionTaskPickerService } from './session-task-picker.service';
import {
  ActiveFocusSessionDto,
  AdvanceFocusSessionDto,
  AutoPauseFocusSessionDto,
  AutoResumeFocusSessionDto,
  ClaimHostDto,
  EndFocusSessionDto,
  ExtendFocusSessionDto,
  FocusSessionDetailDto,
  FocusSessionIdParamDto,
  FocusSessionListDto,
  FocusSessionListQueryDto,
  FocusSessionStateDto,
  GenerateSessionDraftDto,
  PickSessionTasksRequestDto,
  PickSessionTasksResultDto,
  SessionAiSummaryDto,
  SessionConnectionQueryDto,
  SessionDraftDto,
  SessionSummaryDto,
  SetCurrentTaskDto,
  SetSessionTasksDto,
  StartFocusSessionDto,
  UpsertDistractionEventsDto,
  UpsertDistractionEventsResultDto,
} from './dto/focus-sessions.dto';

type StateBody = z.input<typeof FocusSessionStateSchema>;
type ActiveBody = z.input<typeof ActiveFocusSessionSchema>;
type ListBody = z.input<typeof FocusSessionListSchema>;
type DetailBody = z.input<typeof FocusSessionDetailSchema>;
type SummaryBody = z.input<typeof SessionSummarySchema>;
type AiSummaryBody = z.input<typeof SessionAiSummarySchema>;
type DraftBody = z.input<typeof SessionDraftSchema>;
type PickTasksBody = z.input<typeof PickSessionTasksResultSchema>;
type DistractionResultBody = z.input<typeof UpsertDistractionEventsResultSchema>;

@ApiTags('Focus sessions')
@Controller('focus-sessions')
export class FocusSessionsController {
  constructor(
    private readonly sessions: FocusSessionsService,
    private readonly drafts: SessionDraftService,
    private readonly picker: SessionTaskPickerService,
    private readonly aiSummary: SessionAiSummaryService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Start a focus session', operationId: 'focusSessions_start' })
  @ZodResponse({ status: 201, type: FocusSessionStateDto })
  @ApiErrors(
    'SESSION_ALREADY_ACTIVE',
    'SCREEN_EXTENSION_NOT_READY',
    'MONITORING_CONSENT_REQUIRED',
    'TASK_NOT_FOUND',
    'SESSION_TASK_LIMIT',
    'SESSION_TASK_INVALID',
    'TASK_BLOCK_NOT_FOUND',
    'VALIDATION_FAILED',
  )
  async start(@CurrentUser() user: User, @Body() body: StartFocusSessionDto) {
    return (await this.sessions.start(
      user.id,
      body,
      user.clientType === 'WEB' ? user.authSessionId : undefined,
    )) as unknown as StateBody;
  }

  @Post('generate')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Generate focus session copy from selected tasks',
    operationId: 'focusSessions_generateDraft',
  })
  @ZodResponse({ status: 200, type: SessionDraftDto })
  @ApiErrors(
    'TASK_NOT_FOUND',
    'SESSION_TASK_INVALID',
    'AI_PROVIDER_UNAVAILABLE',
    'AI_INVALID_OUTPUT',
    'VALIDATION_FAILED',
    'RATE_LIMITED',
  )
  async generateDraft(@CurrentUser() user: User, @Body() body: GenerateSessionDraftDto) {
    return (await this.drafts.generate(user.id, body.taskIds)) as unknown as DraftBody;
  }

  @Post('pick-tasks')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Pick a focused task set from candidate tasks',
    operationId: 'focusSessions_pickTasks',
  })
  @ZodResponse({ status: 200, type: PickSessionTasksResultDto })
  @ApiErrors(
    'TASK_NOT_FOUND',
    'SESSION_TASK_INVALID',
    'AI_PROVIDER_UNAVAILABLE',
    'AI_INVALID_OUTPUT',
    'VALIDATION_FAILED',
    'RATE_LIMITED',
  )
  async pickTasks(@CurrentUser() user: User, @Body() body: PickSessionTasksRequestDto) {
    return (await this.picker.pick(user.id, body.taskIds)) as unknown as PickTasksBody;
  }

  // Literal paths are declared before `:id` so they are never captured as ids.
  @Get('active')
  @ApiOperation({ summary: 'Get the active session', operationId: 'focusSessions_active' })
  @ZodResponse({ status: 200, type: ActiveFocusSessionDto })
  async active(@CurrentUser() user: User, @Query() query: SessionConnectionQueryDto) {
    const session = await this.sessions.active(user.id, query.connectionId);
    return { session } as unknown as ActiveBody;
  }

  @Get()
  @ApiOperation({ summary: 'List session history', operationId: 'focusSessions_list' })
  @ZodResponse({ status: 200, type: FocusSessionListDto })
  @ApiErrors('VALIDATION_FAILED')
  async list(@CurrentUser() user: User, @Query() query: FocusSessionListQueryDto) {
    return (await this.sessions.list(user.id, query)) as unknown as ListBody;
  }

  @Get(':id/summary')
  @ApiOperation({ summary: 'Session summary', operationId: 'focusSessions_summary' })
  @ZodResponse({ status: 200, type: SessionSummaryDto })
  @ApiErrors('SESSION_NOT_FOUND', 'SESSION_NOT_ENDED')
  async summary(@CurrentUser() user: User, @Param() params: FocusSessionIdParamDto) {
    return (await this.sessions.summary(user.id, params.id)) as unknown as SummaryBody;
  }

  @Post(':id/ai-summary')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Generate an AI summary for an ended session',
    operationId: 'focusSessions_aiSummary',
  })
  @ZodResponse({ status: 200, type: SessionAiSummaryDto })
  @ApiErrors(
    'SESSION_NOT_FOUND',
    'SESSION_NOT_ENDED',
    'AI_PROVIDER_UNAVAILABLE',
    'AI_INVALID_OUTPUT',
    'VALIDATION_FAILED',
    'RATE_LIMITED',
  )
  async generateAiSummary(@CurrentUser() user: User, @Param() params: FocusSessionIdParamDto) {
    return (await this.aiSummary.generate(user.id, params.id)) as unknown as AiSummaryBody;
  }

  @Get(':id')
  @ApiOperation({ summary: 'Session detail', operationId: 'focusSessions_detail' })
  @ZodResponse({ status: 200, type: FocusSessionDetailDto })
  @ApiErrors('SESSION_NOT_FOUND')
  async detail(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Query() query: SessionConnectionQueryDto,
  ) {
    return (await this.sessions.detail(
      user.id,
      params.id,
      query.connectionId,
    )) as unknown as DetailBody;
  }

  @Put(':id/tasks')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Replace the session task selection',
    operationId: 'focusSessions_setTasks',
  })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors(
    'SESSION_NOT_FOUND',
    'SESSION_INVALID_TRANSITION',
    'SESSION_TASK_LIMIT',
    'SESSION_TASK_INVALID',
    'TASK_NOT_FOUND',
    'VALIDATION_FAILED',
  )
  async setTasks(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Body() body: SetSessionTasksDto,
    @Query('connectionId') connectionId?: string,
  ) {
    return (await this.sessions.setTasks(
      user.id,
      params.id,
      body,
      connectionId,
    )) as unknown as StateBody;
  }

  @Post(':id/current-task')
  @ApiQuery({ name: 'connectionId', required: false })
  @HttpCode(200)
  @ApiOperation({
    summary: 'Switch the current session task',
    operationId: 'focusSessions_setCurrentTask',
  })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors(
    'SESSION_NOT_FOUND',
    'SESSION_INVALID_TRANSITION',
    'SESSION_TASK_INVALID',
    'TASK_NOT_FOUND',
    'VALIDATION_FAILED',
  )
  @ApiQuery({ name: 'connectionId', required: false })
  async setCurrentTask(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Body() body: SetCurrentTaskDto,
    @Query('connectionId') connectionId?: string,
  ) {
    return (await this.sessions.setCurrentTask(
      user.id,
      params.id,
      body.taskId,
      connectionId,
    )) as unknown as StateBody;
  }

  @Post(':id/pause')
  @ApiQuery({ name: 'connectionId', required: false })
  @HttpCode(200)
  @ApiOperation({ summary: 'Pause the session', operationId: 'focusSessions_pause' })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors('SESSION_NOT_FOUND', 'SESSION_INVALID_TRANSITION')
  async pause(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Query('connectionId') connectionId?: string,
  ) {
    return (await this.sessions.pause(user.id, params.id, connectionId)) as unknown as StateBody;
  }

  @Post(':id/resume')
  @ApiQuery({ name: 'connectionId', required: false })
  @HttpCode(200)
  @ApiOperation({ summary: 'Resume the session', operationId: 'focusSessions_resume' })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors(
    'SESSION_NOT_FOUND',
    'SESSION_INVALID_TRANSITION',
    'MONITORING_CONSENT_REQUIRED',
    'SCREEN_EXTENSION_NOT_READY',
  )
  async resume(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Query('connectionId') connectionId?: string,
  ) {
    return (await this.sessions.resume(
      user.id,
      params.id,
      connectionId,
      user.clientType === 'WEB' ? user.authSessionId : undefined,
    )) as unknown as StateBody;
  }

  @Post(':id/auto-pause')
  @HttpCode(200)
  @ApiOperation({ summary: 'Auto-pause on a violation', operationId: 'focusSessions_autoPause' })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors(
    'SESSION_NOT_FOUND',
    'SESSION_INVALID_TRANSITION',
    'SESSION_NOT_HOST',
    'VALIDATION_FAILED',
  )
  async autoPause(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Body() body: AutoPauseFocusSessionDto,
  ) {
    return (await this.sessions.autoPause(
      user.id,
      params.id,
      body.distractionEventId,
      body.connectionId,
    )) as unknown as StateBody;
  }

  @Post(':id/auto-resume')
  @HttpCode(200)
  @ApiOperation({ summary: 'Auto-resume after recovery', operationId: 'focusSessions_autoResume' })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors(
    'SESSION_NOT_FOUND',
    'SESSION_INVALID_TRANSITION',
    'SESSION_NOT_HOST',
    'SCREEN_EXTENSION_NOT_READY',
    'VALIDATION_FAILED',
  )
  async autoResume(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Body() body: AutoResumeFocusSessionDto,
  ) {
    return (await this.sessions.autoResume(
      user.id,
      params.id,
      body.connectionId,
      user.clientType === 'WEB' ? user.authSessionId : undefined,
    )) as unknown as StateBody;
  }

  @Post(':id/extend')
  @ApiQuery({ name: 'connectionId', required: false })
  @HttpCode(200)
  @ApiOperation({ summary: 'Extend the focus phase', operationId: 'focusSessions_extend' })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors(
    'SESSION_NOT_FOUND',
    'SESSION_INVALID_TRANSITION',
    'SESSION_EXTENSION_LIMIT',
    'VALIDATION_FAILED',
  )
  async extend(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Body() body: ExtendFocusSessionDto,
    @Query('connectionId') connectionId?: string,
  ) {
    return (await this.sessions.extend(
      user.id,
      params.id,
      body.minutes,
      connectionId,
      user.clientType === 'WEB' ? user.authSessionId : undefined,
    )) as unknown as StateBody;
  }

  @Post(':id/skip-break')
  @ApiQuery({ name: 'connectionId', required: false })
  @HttpCode(200)
  @ApiOperation({ summary: 'Skip the break', operationId: 'focusSessions_skipBreak' })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors('SESSION_NOT_FOUND', 'SESSION_INVALID_TRANSITION', 'SCREEN_EXTENSION_NOT_READY')
  async skipBreak(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Query('connectionId') connectionId?: string,
  ) {
    return (await this.sessions.skipBreak(
      user.id,
      params.id,
      connectionId,
      user.clientType === 'WEB' ? user.authSessionId : undefined,
    )) as unknown as StateBody;
  }

  @Post(':id/advance')
  @HttpCode(200)
  @ApiOperation({ summary: 'Advance the phase', operationId: 'focusSessions_advance' })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors(
    'SESSION_NOT_FOUND',
    'SESSION_INVALID_TRANSITION',
    'SESSION_PHASE_NOT_DUE',
    'SCREEN_EXTENSION_NOT_READY',
    'SESSION_NOT_HOST',
    'VALIDATION_FAILED',
  )
  async advance(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Body() body: AdvanceFocusSessionDto,
  ) {
    return (await this.sessions.advance(
      user.id,
      params.id,
      body,
      user.clientType === 'WEB' ? user.authSessionId : undefined,
    )) as unknown as StateBody;
  }

  @Post(':id/end')
  @ApiQuery({ name: 'connectionId', required: false })
  @HttpCode(200)
  @ApiOperation({ summary: 'End the session', operationId: 'focusSessions_end' })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors('SESSION_NOT_FOUND', 'SESSION_INVALID_TRANSITION', 'VALIDATION_FAILED')
  async end(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Body() body: EndFocusSessionDto,
    @Query('connectionId') connectionId?: string,
  ) {
    return (await this.sessions.end(
      user.id,
      params.id,
      body,
      connectionId,
    )) as unknown as StateBody;
  }

  @Post(':id/claim-host')
  @HttpCode(200)
  @ApiOperation({ summary: 'Claim the session timer', operationId: 'focusSessions_claimHost' })
  @ZodResponse({ status: 200, type: FocusSessionStateDto })
  @ApiErrors('SESSION_NOT_FOUND', 'SESSION_INVALID_TRANSITION', 'VALIDATION_FAILED')
  async claimHost(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Body() body: ClaimHostDto,
  ) {
    return (await this.sessions.claimHost(
      user.id,
      params.id,
      body.connectionId,
    )) as unknown as StateBody;
  }

  @Post(':id/distractions')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Upsert distraction events',
    operationId: 'focusSessions_upsertDistractions',
  })
  @ZodResponse({ status: 200, type: UpsertDistractionEventsResultDto })
  @ApiErrors('SESSION_NOT_FOUND', 'SESSION_NOT_HOST', 'VALIDATION_FAILED')
  async upsertDistractions(
    @CurrentUser() user: User,
    @Param() params: FocusSessionIdParamDto,
    @Body() body: UpsertDistractionEventsDto,
  ) {
    return (await this.sessions.upsertDistractions(
      user.id,
      params.id,
      body,
    )) as unknown as DistractionResultBody;
  }
}
