import { describe, expect, it, vi } from 'vitest';
import type { AiProvider } from '../../../infrastructure/ai/ai-provider';
import type { FocusSessionsRepository, TaskRow } from '../focus-sessions.repository';
import { SessionTaskPickerService } from '../session-task-picker.service';

const tasks = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    title: 'Write the introduction',
    priority: 'HIGH',
    dueDate: '2026-12-10',
    status: 'TODO',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    title: 'Review the method',
    priority: 'MEDIUM',
    dueDate: null,
    status: 'IN_PROGRESS',
  },
] as unknown as TaskRow[];

function build(result: unknown = { taskIds: [tasks[0]!.id, tasks[1]!.id] }) {
  const repository = {
    availableTasks: vi
      .fn()
      .mockImplementation((_userId: string, ids: string[]) =>
        Promise.resolve(tasks.filter((task) => ids.includes(task.id))),
      ),
  } as unknown as FocusSessionsRepository;
  const ai = {
    classifyScreen: vi.fn(),
    generateJson: vi.fn().mockResolvedValue({ object: result, inputTokens: 2, outputTokens: 3 }),
  } as unknown as AiProvider;
  return { service: new SessionTaskPickerService(repository, ai), ai };
}

describe('SessionTaskPickerService', () => {
  it('returns the picked task ids in working order', async () => {
    const { service } = build();
    await expect(
      service.pick(
        'user-1',
        tasks.map((task) => task.id),
      ),
    ).resolves.toEqual({
      taskIds: [tasks[0]!.id, tasks[1]!.id],
    });
  });

  it('rejects ids outside the candidate set', async () => {
    const { service } = build({ taskIds: ['00000000-0000-4000-8000-000000000099'] });
    await expect(
      service.pick(
        'user-1',
        tasks.map((task) => task.id),
      ),
    ).rejects.toMatchObject({
      code: 'AI_INVALID_OUTPUT',
    });
  });

  it('rejects a candidate that is missing or owned by another user', async () => {
    const { service } = build();
    await expect(
      service.pick('user-1', ['00000000-0000-4000-8000-000000000099']),
    ).rejects.toMatchObject({ code: 'TASK_NOT_FOUND' });
  });

  it('rejects tasks that cannot be selected for a session', async () => {
    const done = { ...tasks[0], status: 'DONE' } as unknown as TaskRow;
    const repository = {
      availableTasks: vi.fn().mockResolvedValue([done]),
    } as unknown as FocusSessionsRepository;
    const ai = {
      classifyScreen: vi.fn(),
      generateJson: vi.fn(),
    } as unknown as AiProvider;
    const service = new SessionTaskPickerService(repository, ai);
    await expect(service.pick('user-1', [done.id])).rejects.toMatchObject({
      code: 'SESSION_TASK_INVALID',
    });
  });

  it('deduplicates repeated ids from the model', async () => {
    const { service } = build({ taskIds: [tasks[0]!.id, tasks[0]!.id] });
    await expect(
      service.pick(
        'user-1',
        tasks.map((task) => task.id),
      ),
    ).resolves.toEqual({
      taskIds: [tasks[0]!.id],
    });
  });
});
