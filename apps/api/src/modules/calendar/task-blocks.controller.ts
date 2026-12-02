import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { z } from 'zod';
import type { TaskBlockSchema } from '@fokuslah/schemas';
import { CurrentUser, type CurrentUser as User } from '../../common/auth/current-user.decorator';
import { ApiErrors } from '../../common/errors/api-errors.decorator';
import { CalendarService } from './calendar.service';
import {
  CalendarIdParamDto,
  CreateTaskBlockDto,
  TaskBlockDto,
  UpdateTaskBlockDto,
} from './dto/calendar.dto';

type TaskBlockBody = z.input<typeof TaskBlockSchema>;

/** Task blocks: planned focus time for one task (FR-CAL-06). */
@ApiTags('Calendar')
@Controller('task-blocks')
export class TaskBlocksController {
  constructor(private readonly calendar: CalendarService) {}

  @Post()
  @ApiOperation({ summary: 'Create a task block', operationId: 'task_blocks_create' })
  @ZodResponse({ status: 201, type: TaskBlockDto })
  @ApiErrors('TASK_NOT_FOUND', 'TASK_BLOCK_OVERLAP', 'VALIDATION_FAILED')
  async create(@CurrentUser() user: User, @Body() body: CreateTaskBlockDto) {
    return (await this.calendar.createTaskBlock(user.id, body)) as unknown as TaskBlockBody;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a task block', operationId: 'task_blocks_update' })
  @ZodResponse({ status: 200, type: TaskBlockDto })
  @ApiErrors(
    'TASK_BLOCK_NOT_FOUND',
    'TASK_BLOCK_OVERLAP',
    'TASK_BLOCK_INVALID_STATUS',
    'VALIDATION_FAILED',
  )
  async update(
    @CurrentUser() user: User,
    @Param() params: CalendarIdParamDto,
    @Body() body: UpdateTaskBlockDto,
  ) {
    return (await this.calendar.updateTaskBlock(
      user.id,
      params.id,
      body,
    )) as unknown as TaskBlockBody;
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a task block', operationId: 'task_blocks_delete' })
  @ApiErrors('TASK_BLOCK_NOT_FOUND')
  async remove(@CurrentUser() user: User, @Param() params: CalendarIdParamDto): Promise<void> {
    await this.calendar.deleteTaskBlock(user.id, params.id);
  }
}
