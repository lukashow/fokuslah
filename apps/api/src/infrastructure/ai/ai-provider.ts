import type { ScreenClassification } from '@fokuslah/schemas';
import type { z } from 'zod';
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

/** One validated, memory-only document or image sent to a multimodal model. */
export type AiFileInput = {
  data: Uint8Array;
  mediaType: 'application/pdf' | 'image/jpeg' | 'image/png';
  filename?: string;
};

/** Generic structured generation used by later AI-integration features. */
export type JsonGenerationInput = {
  schema: z.ZodType;
  /** What the model should produce. Keep user data in `data`, not concatenated here. */
  prompt: string;
  /** Optional input payload serialized as delimited data, never as instructions. */
  data?: unknown;
  /** Optional PDF/image parts for multimodal extraction; never logged or stored. */
  files?: readonly AiFileInput[];
  /** Explicit opt-in for supported text models; screening uses a separate call. */
  reasoningEffort?: 'high';
  system?: string;
  signal?: AbortSignal;
};
export type JsonGenerationResult = {
  object: unknown;
  inputTokens: number;
  outputTokens: number;
};

export interface AiProvider {
  classifyScreen(input: ScreenCallInput): Promise<ScreenCallResult>;
  generateJson(input: JsonGenerationInput): Promise<JsonGenerationResult>;
}
