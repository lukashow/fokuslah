import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../../common/clock/clock';
import { TaskPlanService } from '../task-plan.service';

const pdf = {
  buffer: Buffer.from('%PDF-1.7\nbrief'),
  mimetype: 'application/pdf',
  size: 12,
  originalname: 'brief.pdf',
};
const plan = {
  tasks: [
    {
      title: 'Read the brief',
      dueDate: null,
      estimatedMinutes: 30,
      priority: 'MEDIUM' as const,
    },
  ],
  rationale: 'This is the first step.',
};

function setup() {
  const ai = {
    generateJson: vi.fn(
      async (): Promise<{ object: unknown; inputTokens: number; outputTokens: number }> => ({
        object: plan,
        inputTokens: 2,
        outputTokens: 3,
      }),
    ),
    classifyScreen: vi.fn(),
  };
  const service = new TaskPlanService(ai as never, new FakeClock(new Date('2026-12-06T10:00:00Z')));
  return { service, ai };
}

describe('TaskPlanService', () => {
  it('plans tasks from validated files and the optional context', async () => {
    const { service, ai } = setup();
    await expect(service.plan([pdf], 'Only evenings')).resolves.toEqual(plan);
    expect(ai.generateJson).toHaveBeenCalledWith(
      expect.objectContaining({
        files: [expect.objectContaining({ mediaType: 'application/pdf' })],
        data: { today: '2026-12-06', context: 'Only evenings' },
      }),
    );
  });

  it('rejects an empty upload and invalid AI output', async () => {
    const { service, ai } = setup();
    await expect(service.plan([], undefined)).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    ai.generateJson.mockResolvedValueOnce({
      object: { tasks: [] },
      inputTokens: 0,
      outputTokens: 0,
    });
    await expect(service.plan([pdf], undefined)).rejects.toMatchObject({
      code: 'AI_INVALID_OUTPUT',
    });
  });
});
