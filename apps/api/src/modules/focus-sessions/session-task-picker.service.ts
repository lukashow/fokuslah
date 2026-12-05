import { Inject, Injectable } from '@nestjs/common';
import type { PickSessionTasksResult } from '@fokuslah/schemas';
import { PickSessionTasksResultSchema } from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { AI_PROVIDER, type AiProvider } from '../../infrastructure/ai/ai-provider';
import { FocusSessionsRepository } from './focus-sessions.repository';
import { PICK_TASKS_SYSTEM } from './prompts/pick-tasks.v1';

/** Picks a focused task set from the candidate tasks shown in setup. */
@Injectable()
export class SessionTaskPickerService {
  constructor(
    private readonly repository: FocusSessionsRepository,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider,
  ) {}

  async pick(userId: string, taskIds: string[]): Promise<PickSessionTasksResult> {
    const tasks = await this.repository.availableTasks(userId, taskIds);
    if (tasks.length !== taskIds.length) throw new AppException('TASK_NOT_FOUND');
    for (const task of tasks) {
      if (task.status === 'DRAFT' || task.status === 'DONE') {
        throw new AppException('SESSION_TASK_INVALID');
      }
    }

    const candidates = new Set(tasks.map((task) => task.id));
    const { object } = await this.ai.generateJson({
      schema: PickSessionTasksResultSchema,
      system: PICK_TASKS_SYSTEM,
      prompt: 'Pick the best tasks for this session.',
      data: {
        tasks: tasks.map((task) => ({
          id: task.id,
          title: task.title,
          priority: task.priority,
          dueDate: task.dueDate,
        })),
      },
    });

    const parsed = PickSessionTasksResultSchema.safeParse(object);
    if (!parsed.success || parsed.data.taskIds.some((id) => !candidates.has(id))) {
      throw new AppException('AI_INVALID_OUTPUT');
    }
    const unique = [...new Set(parsed.data.taskIds)];
    if (unique.length === 0) throw new AppException('AI_INVALID_OUTPUT');
    return { taskIds: unique };
  }
}
