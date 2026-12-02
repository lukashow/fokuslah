import {
  SCHEDULING_STEP_MINUTES,
  TASK_BLOCK_MAX_MINUTES,
  TASK_BLOCK_MIN_MINUTES,
  TASK_BLOCK_SOURCES,
  TASK_BLOCK_STATUSES,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

const instant = () => z.iso.datetime({ offset: true });
const GRID_MS = SCHEDULING_STEP_MINUTES * 60_000;

/** BR-CAL-04: 15–240 minutes, on the 15-minute grid (FR-CAL-06). */
export function validTaskBlockWindow(startsAt: string, endsAt: string): boolean {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  const duration = end - start;
  return (
    start % GRID_MS === 0 &&
    duration >= TASK_BLOCK_MIN_MINUTES * 60_000 &&
    duration <= TASK_BLOCK_MAX_MINUTES * 60_000 &&
    duration % GRID_MS === 0
  );
}

/** A planned block of focus time for one task (domain-model §5.11). */
export const TaskBlockSchema = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  startsAt: isoDateTime(),
  endsAt: isoDateTime(),
  status: z.enum(TASK_BLOCK_STATUSES),
  source: z.enum(TASK_BLOCK_SOURCES),
  isLocked: z.boolean(),
  outsideAvailability: z.boolean(),
  focusSessionId: z.uuid().nullable(),
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});

export type TaskBlock = z.infer<typeof TaskBlockSchema>;

export const CreateTaskBlockSchema = z
  .strictObject({
    taskId: z.uuid(),
    startsAt: instant(),
    endsAt: instant(),
  })
  .refine((value) => validTaskBlockWindow(value.startsAt, value.endsAt), {
    message: 'Task blocks are 15–240 minutes on the 15-minute grid',
    path: ['endsAt'],
  });

export type CreateTaskBlockInput = z.infer<typeof CreateTaskBlockSchema>;

export const UpdateTaskBlockSchema = z
  .strictObject({
    startsAt: instant().optional(),
    endsAt: instant().optional(),
    status: z.enum(TASK_BLOCK_STATUSES).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })
  .refine(
    (value) =>
      value.startsAt === undefined ||
      value.endsAt === undefined ||
      validTaskBlockWindow(value.startsAt, value.endsAt),
    { message: 'Task blocks are 15–240 minutes on the 15-minute grid', path: ['endsAt'] },
  );

export type UpdateTaskBlockInput = z.infer<typeof UpdateTaskBlockSchema>;
