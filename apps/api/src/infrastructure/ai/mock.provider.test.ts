import { describe, expect, it } from 'vitest';
import { MockProvider } from './mock.provider';
import { SessionAiSummarySchema } from '@fokuslah/schemas';
import type { ScreenCallInput } from './ai-provider';

const input = (intendedActivity: string): ScreenCallInput => ({
  context: {
    intendedActivity,
    category: 'STUDY',
    tasks: [{ title: 'Study', current: true }],
    targets: [],
  },
  image: new Uint8Array(),
});
describe('deterministic screen provider', () => {
  it.each([
    ['math', 'RELEVANT'],
    ['[mock:irrelevant]', 'IRRELEVANT'],
    ['[mock:uncertain]', 'UNCERTAIN'],
  ])('selects the fixture for %s', async (marker, relevance) => {
    const provider = new MockProvider();
    const first = await provider.classifyScreen(input(marker));
    expect(first.classification.relevance).toBe(relevance);
    expect(first.inputTokens + first.outputTokens).toBe(0);
    expect(await provider.classifyScreen(input(marker))).toEqual(first);
  });
  it('simulates a failed or cancelled check without returning the input', async () => {
    const provider = new MockProvider();
    for (const i of [input('[mock:error]'), { ...input('private'), signal: AbortSignal.abort() }]) {
      await expect(provider.classifyScreen(i)).rejects.toMatchObject({
        code: 'AI_PROVIDER_UNAVAILABLE',
      });
    }
  });
});

describe('deterministic JSON provider', () => {
  it('returns a valid session summary fixture instead of failing the strict contract', async () => {
    const provider = new MockProvider();
    const result = await provider.generateJson({
      schema: SessionAiSummarySchema,
      prompt: 'Summarize this session',
      data: { name: 'Study', focusSeconds: 1500 },
    });
    expect(SessionAiSummarySchema.safeParse(result.object).success).toBe(true);
  });
});
