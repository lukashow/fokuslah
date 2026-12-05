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

  async generateJson({ schema, data, signal }: JsonGenerationInput): Promise<JsonGenerationResult> {
    if (signal?.aborted) throw new AppException('AI_PROVIDER_UNAVAILABLE');
    // Deterministic tests supply the expected object through `data`.
    const parsed = schema.safeParse(data ?? {});
    if (!parsed.success) throw new AppException('AI_INVALID_OUTPUT');
    return { object: parsed.data, inputTokens: 0, outputTokens: 0 };
  }
}
