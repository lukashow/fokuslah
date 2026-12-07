import { describe, expect, it, vi } from 'vitest';
import type { FocusSessionDetail, SessionSummary } from '@fokuslah/schemas';
import type { AiProvider } from '../../../infrastructure/ai/ai-provider';
import type { FocusSessionsService } from '../focus-sessions.service';
import { SessionAiSummaryService } from '../session-ai-summary.service';

const taskId = '00000000-0000-4000-8000-000000000001';
const summary = {
  sessionId: '00000000-0000-4000-8000-000000000010',
  name: 'Study',
  category: 'STUDY',
  status: 'COMPLETED',
  startedAt: '2026-01-01T08:00:00.000Z',
  endedAt: '2026-01-01T08:25:00.000Z',
  metrics: {
    focusSeconds: 1500,
    productiveSeconds: 1200,
    productivityPercent: 80,
    violationCount: 2,
    breakSeconds: 300,
    pausedSeconds: 0,
    perTask: [{ taskId, focusSeconds: 1500, productiveSeconds: 1200 }],
  },
  goals: { daily: null, weekly: null, monthly: null },
  insights: [],
  tasksCompleted: [{ taskId, title: 'Read the chapter' }],
  tasksAdded: [],
} as unknown as SessionSummary;
const detail = {
  session: { tasks: [{ taskId, title: 'Read the chapter' }] },
} as unknown as FocusSessionDetail;

function build(result: unknown = { summary: 'Good focus.', recommendations: ['Keep going.'] }) {
  const sessions = {
    summary: vi.fn().mockResolvedValue(summary),
    detail: vi.fn().mockResolvedValue(detail),
  } as unknown as FocusSessionsService;
  const ai = {
    classifyScreen: vi.fn(),
    generateJson: vi.fn().mockResolvedValue({ object: result, inputTokens: 4, outputTokens: 5 }),
  } as unknown as AiProvider;
  return { service: new SessionAiSummaryService(sessions, ai), ai };
}

describe('SessionAiSummaryService', () => {
  it('passes the session metrics and task titles to the model', async () => {
    const { service, ai } = build();
    await expect(service.generate('user-1', summary.sessionId)).resolves.toEqual({
      summary: 'Good focus.',
      recommendations: ['Keep going.'],
    });
    expect(ai.generateJson).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Study',
          perTask: [{ title: 'Read the chapter', focusSeconds: 1500, productiveSeconds: 1200 }],
        }),
      }),
    );
  });

  it('clamps overlong summaries and recommendations before applying the contract', async () => {
    const { service } = build({
      summary: 'x'.repeat(900),
      recommendations: Array.from({ length: 6 }, (_, index) => `${index}${'y'.repeat(240)}`),
    });
    const result = await service.generate('user-1', summary.sessionId);
    expect(result.summary).toHaveLength(800);
    expect(result.recommendations).toHaveLength(5);
    for (const recommendation of result.recommendations)
      expect(recommendation.length).toBeLessThanOrEqual(200);
  });
  it('rejects an output outside the AI summary contract', async () => {
    const { service } = build({ summary: '', recommendations: [] });
    await expect(service.generate('user-1', summary.sessionId)).rejects.toMatchObject({
      code: 'AI_INVALID_OUTPUT',
    });
  });
});
