import { describe, expect, it, vi } from 'vitest';
import type { AiProvider } from '../../../infrastructure/ai/ai-provider';
import { AppException } from '../../../common/errors/app.exception';
import type { FocusSessionsRepository, TaskRow } from '../focus-sessions.repository';
import { SessionDraftService } from '../session-draft.service';

const intro = {
  id: '00000000-0000-4000-8000-000000000001',
  title: 'Write the introduction',
  notes: '  Cover the research question.  ',
  priority: 'HIGH',
  dueDate: '2026-12-10',
  status: 'TODO',
} as unknown as TaskRow;
const review = {
  id: '00000000-0000-4000-8000-000000000002',
  title: 'Review the method',
  notes: null,
  priority: 'MEDIUM',
  dueDate: null,
  status: 'IN_PROGRESS',
} as unknown as TaskRow;

function build(tasks: TaskRow[], draft: unknown = {}) {
  const repository = {
    availableTasks: vi
      .fn()
      .mockImplementation((_userId: string, ids: string[]) =>
        Promise.resolve(tasks.filter((task) => ids.includes(task.id))),
      ),
  } as unknown as FocusSessionsRepository;
  const ai = {
    classifyScreen: vi.fn(),
    generateJson: vi.fn().mockResolvedValue({ object: draft, inputTokens: 3, outputTokens: 4 }),
  } as unknown as AiProvider;
  return { service: new SessionDraftService(repository, ai), ai, repository };
}

describe('SessionDraftService', () => {
  it('generates copy from the selected tasks in working order', async () => {
    const draft = {
      name: 'Draft and review',
      category: 'STUDY',
      description: 'Write the introduction and review the method.',
    };
    const { service, ai } = build([intro, review], draft);

    await expect(service.generate('user-1', [review.id, intro.id])).resolves.toEqual(draft);
    expect(ai.generateJson).toHaveBeenCalledWith(
      expect.objectContaining({
        reasoningEffort: 'high',
        data: {
          tasks: [
            { title: review.title, priority: review.priority, dueDate: review.dueDate },
            {
              title: intro.title,
              notes: 'Cover the research question.',
              priority: intro.priority,
              dueDate: intro.dueDate,
            },
          ],
        },
      }),
    );
  });

  it('rejects a task id that is missing or owned by another user', async () => {
    const { service, ai, repository } = build([intro]);
    await expect(service.generate('user-1', [review.id])).rejects.toMatchObject({
      code: 'TASK_NOT_FOUND',
    });
    expect(repository.availableTasks).toHaveBeenCalledWith('user-1', [review.id]);
    expect(ai.generateJson).not.toHaveBeenCalled();
  });

  it('rejects tasks that cannot be selected for a session', async () => {
    const done = { ...intro, status: 'DONE' } as unknown as TaskRow;
    const { service } = build([done]);
    await expect(service.generate('user-1', [done.id])).rejects.toMatchObject({
      code: 'SESSION_TASK_INVALID',
    });
  });

  it('rejects an output that does not match the draft contract', async () => {
    const { service } = build([intro], { name: '', category: 'STUDY', description: 'x' });
    await expect(service.generate('user-1', [intro.id])).rejects.toMatchObject({
      code: 'AI_INVALID_OUTPUT',
    });
  });

  it('propagates provider unavailability', async () => {
    const { service, ai } = build([intro]);
    vi.mocked(ai.generateJson).mockRejectedValueOnce(new AppException('AI_PROVIDER_UNAVAILABLE'));
    await expect(service.generate('user-1', [intro.id])).rejects.toMatchObject({
      code: 'AI_PROVIDER_UNAVAILABLE',
    });
  });
});
