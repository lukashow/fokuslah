import type { ScreenClassification } from '@fokuslah/schemas';
import type { ScreenPromptInput } from './prompts/screen-relevance.v2';

/** Internal P1 port. The planner adds its own call at M9; no feature imports the SDK. */
export const AI_PROVIDER = Symbol('AI_PROVIDER');
export type ScreenCallInput = {
  context: ScreenPromptInput;
  /** Caller-validated fresh JPEG; request memory only. */
  image: Uint8Array;
  signal?: AbortSignal;
  /** Revalidate the live share and owner consent just before an outbound attempt. */
  authorizeAttempt?: () => Promise<void>;
};
export type ScreenCallResult = {
  classification: ScreenClassification;
  inputTokens: number;
  outputTokens: number;
};
export interface AiProvider {
  classifyScreen(input: ScreenCallInput): Promise<ScreenCallResult>;
}
