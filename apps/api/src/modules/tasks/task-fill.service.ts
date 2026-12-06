import { Inject, Injectable } from '@nestjs/common';
import type { TaskFillResult } from '@fokuslah/schemas';
import { TaskFillResultSchema } from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { AI_PROVIDER, type AiProvider } from '../../infrastructure/ai/ai-provider';
import { TASK_FILL_SYSTEM } from './prompts/task-fill.v1';

/** Fills priority and estimate from a task title for the add form. */
@Injectable()
export class TaskFillService {
  constructor(@Inject(AI_PROVIDER) private readonly ai: AiProvider) {}

  async fill(title: string): Promise<TaskFillResult> {
    const { object } = await this.ai.generateJson({
      schema: TaskFillResultSchema,
      system: TASK_FILL_SYSTEM,
      prompt: 'Fill the task priority and estimate.',
      data: { title },
    });

    const parsed = TaskFillResultSchema.safeParse(object);
    if (!parsed.success) throw new AppException('AI_INVALID_OUTPUT');
    return parsed.data;
  }
}
