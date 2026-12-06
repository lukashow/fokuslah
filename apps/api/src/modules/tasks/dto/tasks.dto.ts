import {
  CreateTaskSchema,
  IdParamSchema,
  ReorderTasksSchema,
  SessionTaskPanelSchema,
  TaskDetailSchema,
  TaskFillRequestSchema,
  TaskFillResultSchema,
  TaskListQuerySchema,
  TaskListSchema,
  TaskPlanSchema,
  TaskSchema,
  UpdateTaskSchema,
} from '@fokuslah/schemas';
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export class CreateTaskDto extends createZodDto(CreateTaskSchema) {}
export class UpdateTaskDto extends createZodDto(UpdateTaskSchema) {}
export class TaskListQueryDto extends createZodDto(TaskListQuerySchema) {}
export class TaskDto extends createZodDto(TaskSchema) {}
export class TaskListDto extends createZodDto(TaskListSchema) {}
export class TaskDetailDto extends createZodDto(TaskDetailSchema) {}
export class TaskPanelDto extends createZodDto(SessionTaskPanelSchema) {}
export class ReorderTasksDto extends createZodDto(ReorderTasksSchema) {}
export class TaskFillRequestDto extends createZodDto(TaskFillRequestSchema) {}
export class TaskFillResultDto extends createZodDto(TaskFillResultSchema) {}
export class TaskPlanDto extends createZodDto(TaskPlanSchema) {}
export class TaskIdParamDto extends createZodDto(IdParamSchema) {}
export class TaskPanelQueryDto extends createZodDto(z.strictObject({ sessionId: z.uuid() })) {}
