import { TASK_CLIENT_STATUSES, TASK_PRIORITIES, TASK_STATUSES } from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
import { PaginationQuerySchema, paginated } from '../common/pagination.schema';

const LocalDate = z.iso.date();
export const TASK_NOTES_MAX_LENGTH = 5000;

export const TaskSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(200),
  notes: z.string().max(TASK_NOTES_MAX_LENGTH).nullable(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  dueDate: LocalDate.nullable(),
  estimatedMinutes: z.int().min(5).max(600).nullable(),
  sortOrder: z.int(),
  productiveSecondsTotal: z.int().nonnegative(),
  completedAt: isoDateTime().nullable(),
  createdInSessionId: z.uuid().nullable(),
  createdAt: isoDateTime(),
});

export type Task = z.infer<typeof TaskSchema>;

/** `POST /tasks` (FR-TLS-01); `createdInSessionId` is set by the session panel. */
export const CreateTaskSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(TASK_NOTES_MAX_LENGTH).nullable().optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: LocalDate.nullable().optional(),
  estimatedMinutes: z.int().min(5).max(600).nullable().optional(),
  createdInSessionId: z.uuid().optional(),
});

export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;

/** `PATCH /tasks/:id`; `DRAFT → TODO` is reserved for the P3 acceptance flow. */
export const UpdateTaskSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(200).optional(),
    notes: z.string().max(TASK_NOTES_MAX_LENGTH).nullable().optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    dueDate: LocalDate.nullable().optional(),
    estimatedMinutes: z.int().min(5).max(600).nullable().optional(),
    // DRAFT is reserved for P3 large-task acceptance (BR-TLS-03).
    status: z.enum(TASK_CLIENT_STATUSES).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' });

export type UpdateTaskInput = z.infer<typeof UpdateTaskSchema>;

export const TASK_DUE_FILTERS = ['TODAY', 'OVERDUE', 'UPCOMING', 'NONE'] as const;

export const TaskListQuerySchema = PaginationQuerySchema.extend({
  // DRAFT is reserved for P3 large-task acceptance (BR-TLS-03).
  status: z.enum(TASK_CLIENT_STATUSES).optional(),
  due: z.enum(TASK_DUE_FILTERS).optional(),
  search: z.string().trim().max(200).optional(),
  createdInSessionId: z.uuid().optional(),
});

export type TaskListQuery = z.infer<typeof TaskListQuerySchema>;

export const TaskListSchema = paginated(TaskSchema);

export type TaskList = z.infer<typeof TaskListSchema>;

export const ReorderTasksSchema = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(2000),
});

/** `POST /tasks/fill`: fill task priority and estimate from its title and optional notes. */
export const TaskFillRequestSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(TASK_NOTES_MAX_LENGTH).optional(),
});

export const TaskFillResultSchema = z.strictObject({
  priority: z.enum(TASK_PRIORITIES),
  estimatedMinutes: z.int().min(5).max(600),
});

export type TaskFillRequest = z.infer<typeof TaskFillRequestSchema>;
export type TaskFillResult = z.infer<typeof TaskFillResultSchema>;

export const TaskPlanRequestSchema = z.strictObject({
  context: z.string().trim().max(250).optional(),
});

export const PlannedTaskSuggestionSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  dueDate: LocalDate.nullable(),
  estimatedMinutes: z.int().min(5).max(600).nullable(),
  priority: z.enum(TASK_PRIORITIES),
});

export type PlannedTaskSuggestion = z.infer<typeof PlannedTaskSuggestionSchema>;

/** `POST /tasks/plan`: AI-suggested tasks plus a short overall rationale. */
export const TaskPlanSchema = z.strictObject({
  tasks: z.array(PlannedTaskSuggestionSchema).max(1000),
  rationale: z.string().trim().min(1).max(4000),
});

export type TaskPlan = z.infer<typeof TaskPlanSchema>;

/** `GET /tasks/panel?sessionId=` (FR-TLS-05a). */
export const TaskSummarySchema = z.object({
  id: z.uuid(),
  title: z.string().max(200),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  dueDate: LocalDate.nullable(),
  current: z.boolean().optional(),
});

export const SessionTaskPanelSchema = z.object({
  selected: z.array(TaskSummarySchema),
  dueTodayOrOverdue: z.array(TaskSummarySchema),
  undated: z.array(TaskSummarySchema),
});

export type SessionTaskPanel = z.infer<typeof SessionTaskPanelSchema>;

/** `GET /tasks/:id` (FR-TLS-04). */
export const TaskDetailSchema = z.object({
  task: TaskSchema,
  sessions: z.array(
    z.object({
      sessionId: z.uuid(),
      startedAt: isoDateTime(),
      focusSeconds: z.int().nonnegative(),
      productiveSeconds: z.int().nonnegative(),
    }),
  ),
  taskBlocks: z.array(
    z.object({
      id: z.uuid(),
      startsAt: isoDateTime(),
      endsAt: isoDateTime(),
      status: z.string(),
    }),
  ),
});

export type TaskDetail = z.infer<typeof TaskDetailSchema>;
