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
    const fixture = files?.length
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
    const parsed = schema.safeParse(data ?? fixture);
    if (!parsed.success) throw new AppException('AI_INVALID_OUTPUT');
    return { object: parsed.data, inputTokens: 0, outputTokens: 0 };
  }
}
