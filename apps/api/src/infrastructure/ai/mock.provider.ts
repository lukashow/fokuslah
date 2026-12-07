import { ScreenClassificationSchema, type ScreenClassification } from '@fokuslah/schemas';
import { AppException } from '@/common/errors/app.exception';
import type {
  AiProvider,
  JsonGenerationInput,
  JsonGenerationResult,
  ScreenCallInput,
  ScreenCallResult,
} from './ai-provider';
import { buildScreenPrompt } from './prompts/screen-relevance.v2';

export class MockProvider implements AiProvider {
  async classifyScreen({ context, signal }: ScreenCallInput): Promise<ScreenCallResult> {
    if (signal?.aborted) throw new AppException('AI_PROVIDER_UNAVAILABLE');
    buildScreenPrompt(context); // same privacy and budget constraints as the real path
    const activity = context.intendedActivity;
    if (activity.includes('[mock:error]')) throw new AppException('AI_PROVIDER_UNAVAILABLE');
    const classification: ScreenClassification = activity.includes('[mock:irrelevant]')
      ? {
          relevance: 'IRRELEVANT',
          category: 'ENTERTAINMENT',
          reasonCode: 'ENTERTAINMENT_CONTENT',
          confidence: 0.9,
        }
      : activity.includes('[mock:uncertain]')
        ? { relevance: 'UNCERTAIN', category: null, reasonCode: 'AMBIGUOUS', confidence: 0.5 }
        : {
            relevance: 'RELEVANT',
            category: null,
            reasonCode: 'MATCHES_ACTIVITY',
            confidence: 0.9,
          };
    return {
      classification: ScreenClassificationSchema.parse(classification),
      inputTokens: 0,
      outputTokens: 0,
    };
  }

  async generateJson({
    schema,
    data,
    files,
    signal,
  }: JsonGenerationInput): Promise<JsonGenerationResult> {
    if (signal?.aborted) throw new AppException('AI_PROVIDER_UNAVAILABLE');
    // Deterministic tests supply the expected object through `data`; a file-only
    // request still returns one stable fixed commitment for UI/e2e flows.
    const commitmentFixture = files?.length
      ? {
          commitments: [
            {
              title: 'Mock lecture',
              category: 'CLASS',
              weekdays: ['MONDAY'],
              startTime: '09:00',
              endTime: '10:00',
            },
          ],
        }
      : {};
    const sessionSummaryFixture = {
      summary:
        'You kept a steady focus block and finished the main task. A short distraction appeared mid-session; the next session can protect the first 25 minutes.',
      recommendations: [
        'Start with the same 25-minute focus block.',
        'Close the distracting tab before starting the timer.',
      ],
    };
    const planFixture = files?.length
      ? {
          tasks: [
            {
              title: 'Read the brief',
              dueDate: null,
              estimatedMinutes: 30,
              priority: 'MEDIUM',
            },
            {
              title: 'Draft the submission',
              dueDate: null,
              estimatedMinutes: 120,
              priority: 'HIGH',
            },
          ],
          rationale:
            'Start by reading the brief so the scope is clear. Then split the work into a focused drafting block before review.',
        }
      : {};
    for (const candidate of [sessionSummaryFixture, data, commitmentFixture, planFixture]) {
      const parsed = schema.safeParse(candidate);
      if (parsed.success) return { object: parsed.data, inputTokens: 0, outputTokens: 0 };
    }
    throw new AppException('AI_INVALID_OUTPUT');
  }
}
