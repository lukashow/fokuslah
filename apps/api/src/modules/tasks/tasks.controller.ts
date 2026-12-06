import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { ZodResponse } from 'nestjs-zod';
import { TaskPlanRequestSchema } from '@fokuslah/schemas';
import type {
  TaskSchema,
  TaskDetailSchema,
  TaskFillResultSchema,
  TaskListSchema,
  TaskPlanSchema,
  SessionTaskPanelSchema,
} from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { AppException } from '../../common/errors/app.exception';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import {
  FIXED_COMMITMENT_UPLOAD_MAX_BYTES,
  FIXED_COMMITMENT_UPLOAD_MAX_FILES,
} from '@fokuslah/shared';
import { TaskFillService } from './task-fill.service';
import { TaskPlanService } from './task-plan.service';
import { TasksService } from './tasks.service';
import {
  CreateTaskDto,
  ReorderTasksDto,
  TaskDetailDto,
  TaskDto,
  TaskFillRequestDto,
  TaskFillResultDto,
  TaskIdParamDto,
  TaskListDto,
  TaskListQueryDto,
  TaskPanelDto,
  TaskPanelQueryDto,
  TaskPlanDto,
  UpdateTaskDto,
} from './dto/tasks.dto';

type TaskBody = z.input<typeof TaskSchema>;
type TaskListBody = z.input<typeof TaskListSchema>;
type TaskDetailBody = z.input<typeof TaskDetailSchema>;
type TaskPanelBody = z.input<typeof SessionTaskPanelSchema>;
type TaskFillBody = z.input<typeof TaskFillResultSchema>;
type TaskPlanBody = z.input<typeof TaskPlanSchema>;

@ApiTags('Tasks')
@Controller('tasks')
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly fillService: TaskFillService,
    private readonly planService: TaskPlanService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List tasks', operationId: 'tasks_list' })
  @ZodResponse({ status: 200, type: TaskListDto })
  async list(@CurrentUser() user: User, @Query() query: TaskListQueryDto) {
    return (await this.tasks.list(user.id, { ...query })) as unknown as TaskListBody;
  }

  @Post()
  @ApiOperation({ summary: 'Create a task', operationId: 'tasks_create' })
  @ZodResponse({ status: 201, type: TaskDto })
  @ApiErrors('TASK_LIMIT', 'SESSION_NOT_FOUND', 'VALIDATION_FAILED')
  async create(@CurrentUser() user: User, @Body() body: CreateTaskDto) {
    return (await this.tasks.create(user.id, body)) as unknown as TaskBody;
  }

  // Declared before :id so the literal path is never captured as an id.
  @Get('panel')
  @ApiOperation({ summary: 'Session task panel', operationId: 'tasks_panel' })
  @ZodResponse({ status: 200, type: TaskPanelDto })
  @ApiErrors('SESSION_NOT_FOUND')
  async panel(@CurrentUser() user: User, @Query() query: TaskPanelQueryDto) {
    return (await this.tasks.panel(user.id, query.sessionId)) as unknown as TaskPanelBody;
  }

  @Post('reorder')
  @HttpCode(204)
  @ApiOperation({ summary: 'Reorder tasks', operationId: 'tasks_reorder' })
  @ApiErrors('TASK_NOT_FOUND', 'VALIDATION_FAILED')
  async reorder(@CurrentUser() user: User, @Body() body: ReorderTasksDto): Promise<void> {
    await this.tasks.reorder(user.id, body.ids);
  }

  @Post('fill')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Fill task priority and estimate from the title',
    operationId: 'tasks_fill',
  })
  @ZodResponse({ status: 200, type: TaskFillResultDto })
  @ApiErrors('AI_PROVIDER_UNAVAILABLE', 'AI_INVALID_OUTPUT', 'VALIDATION_FAILED', 'RATE_LIMITED')
  async fill(@Body() body: TaskFillRequestDto) {
    return (await this.fillService.fill(body.title)) as unknown as TaskFillBody;
  }

  @Post('plan')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FilesInterceptor('files', FIXED_COMMITMENT_UPLOAD_MAX_FILES, {
      limits: {
        fileSize: FIXED_COMMITMENT_UPLOAD_MAX_BYTES,
        files: FIXED_COMMITMENT_UPLOAD_MAX_FILES,
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: {
        files: {
          type: 'array',
          maxItems: FIXED_COMMITMENT_UPLOAD_MAX_FILES,
          items: { type: 'string', format: 'binary' },
        },
        context: { type: 'string', maxLength: 250 },
      },
    },
  })
  @ApiOperation({
    summary: 'Plan tasks from an assignment brief',
    operationId: 'tasks_plan',
  })
  @ZodResponse({ status: 200, type: TaskPlanDto })
  @ApiErrors(
    'DOCUMENT_TOO_LARGE',
    'DOCUMENT_TYPE_UNSUPPORTED',
    'AI_PROVIDER_UNAVAILABLE',
    'AI_INVALID_OUTPUT',
    'VALIDATION_FAILED',
    'RATE_LIMITED',
  )
  async plan(
    @Body() body: unknown,
    @UploadedFiles()
    files: import('../../infrastructure/ai/document-upload').DocumentUpload[] | undefined,
  ) {
    const parts = TaskPlanRequestSchema.safeParse(body ?? {});
    if (!parts.success) throw new AppException('VALIDATION_FAILED');
    return (await this.planService.plan(
      files ?? [],
      parts.data.context,
    )) as unknown as TaskPlanBody;
  }

  @Get(':id')
  @ApiOperation({ summary: 'Task detail', operationId: 'tasks_detail' })
  @ZodResponse({ status: 200, type: TaskDetailDto })
  @ApiErrors('TASK_NOT_FOUND')
  async detail(@CurrentUser() user: User, @Param() params: TaskIdParamDto) {
    return (await this.tasks.detail(user.id, params.id)) as unknown as TaskDetailBody;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a task', operationId: 'tasks_update' })
  @ZodResponse({ status: 200, type: TaskDto })
  @ApiErrors('TASK_NOT_FOUND', 'TASK_INVALID_STATUS', 'VALIDATION_FAILED')
  async update(
    @CurrentUser() user: User,
    @Param() params: TaskIdParamDto,
    @Body() body: UpdateTaskDto,
  ) {
    return (await this.tasks.update(user.id, params.id, body)) as unknown as TaskBody;
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a task', operationId: 'tasks_delete' })
  @ApiErrors('TASK_NOT_FOUND')
  async remove(@CurrentUser() user: User, @Param() params: TaskIdParamDto): Promise<void> {
    await this.tasks.remove(user.id, params.id);
  }
}
