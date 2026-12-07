import { Inject, Injectable } from '@nestjs/common';
import type { SessionDraft } from '@fokuslah/schemas';
import { SessionDraftSchema } from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { AI_PROVIDER, type AiProvider } from '../../infrastructure/ai/ai-provider';
import { FocusSessionsRepository, type TaskRow } from './focus-sessions.repository';
import { SESSION_DRAFT_SYSTEM } from './prompts/session-draft.v1';

/** Generates the focus setup copy from the already-selected task list. */
@Injectable()
export class SessionDraftService {
  constructor(
    private readonly repository: FocusSessionsRepository,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider,
  ) {}

  async generate(userId: string, taskIds: string[]): Promise<SessionDraft> {
    const tasks = await this.repository.availableTasks(userId, taskIds);
    if (tasks.length !== taskIds.length) throw new AppException('TASK_NOT_FOUND');

    const byId = new Map(tasks.map((task) => [task.id, task]));
    const ordered = taskIds
      .map((id) => byId.get(id))
      .filter((task): task is TaskRow => Boolean(task));
    for (const task of ordered) {
      // BR-SES-18: only open, owned tasks can seed a session.
      if (task.status === 'DRAFT' || task.status === 'DONE') {
        throw new AppException('SESSION_TASK_INVALID');
      }
    }

    const { object } = await this.ai.generateJson({
      schema: SessionDraftSchema,
      system: SESSION_DRAFT_SYSTEM,
      prompt: 'Generate the session name, category and description for these tasks.',
      reasoningEffort: 'high',
      data: {
        tasks: ordered.map((task) => ({
          title: task.title,
          ...(task.notes?.trim() ? { notes: task.notes.trim() } : {}),
          priority: task.priority,
          dueDate: task.dueDate,
        })),
      },
    });

    const parsed = SessionDraftSchema.safeParse(object);
    if (!parsed.success) throw new AppException('AI_INVALID_OUTPUT');
    return parsed.data;
  }
}
