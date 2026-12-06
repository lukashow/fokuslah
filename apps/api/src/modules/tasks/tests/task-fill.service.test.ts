import { describe, expect, it, vi } from 'vitest';
import { AppException } from '../../../common/errors/app.exception';
import type { AiProvider } from '../../../infrastructure/ai/ai-provider';
import { TaskFillService } from '../task-fill.service';

function build(result: unknown = { priority: 'HIGH', estimatedMinutes: 45 }) {
  const ai = {
    classifyScreen: vi.fn(),
    generateJson: vi.fn().mockResolvedValue({ object: result, inputTokens: 2, outputTokens: 3 }),
  } as unknown as AiProvider;
  return { service: new TaskFillService(ai), ai };
}

describe('TaskFillService', () => {
  it('fills priority and estimate from the title', async () => {
    const { service, ai } = build();
    await expect(service.fill('Write the introduction')).resolves.toEqual({
      priority: 'HIGH',
      estimatedMinutes: 45,
    });
    expect(ai.generateJson).toHaveBeenCalledWith(
      expect.objectContaining({ data: { title: 'Write the introduction' } }),
    );
  });

  it('rejects an output outside the task fill contract', async () => {
    const { service } = build({ priority: 'URGENT', estimatedMinutes: 0 });
    await expect(service.fill('Write')).rejects.toMatchObject({ code: 'AI_INVALID_OUTPUT' });
  });

  it('propagates provider unavailability', async () => {
    const { service, ai } = build();
    vi.mocked(ai.generateJson).mockRejectedValueOnce(new AppException('AI_PROVIDER_UNAVAILABLE'));
    await expect(service.fill('Write')).rejects.toMatchObject({
      code: 'AI_PROVIDER_UNAVAILABLE',
    });
  });
});
