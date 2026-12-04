import { createOpenAI } from '@ai-sdk/openai';
import { ScreenClassificationSchema } from '@fokuslah/schemas';
import { Logger } from '@nestjs/common';
import {
  generateObject,
  NoObjectGeneratedError,
  wrapLanguageModel,
  type LanguageModel,
  type ModelMessage,
} from 'ai';
import type { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import type { AiProvider, ScreenCallInput, ScreenCallResult } from './ai-provider';
import { ilmuChatBody } from './ilmu-chat-body';
import { buildScreenPrompt, SCREEN_PROMPT_VERSION } from './prompts/screen-relevance.v2';

type Options = { apiKey: string; model: string; timeoutMs: number } & (
  { provider: 'openai' } | { provider: 'ilmu'; baseURL: string }
);
type Usage = { inputTokens?: number; outputTokens?: number };

function request(
  provider: Options['provider'],
  model: LanguageModel,
  input: ScreenCallInput,
  signal: AbortSignal,
) {
  const { system, text } = buildScreenPrompt(input.context);
  const messages: ModelMessage[] = [
    {
      role: 'user',
      content: [
        { type: 'text', text },
        { type: 'image', image: input.image, mediaType: 'image/jpeg' },
      ],
    },
  ];
  return {
    model,
    schema: ScreenClassificationSchema,
    system,
    messages,
    abortSignal: signal,
    maxRetries: 0,
    ...(provider === 'openai' && {
      providerOptions: { openai: { store: false, strictJsonSchema: true } },
    }),
    experimental_telemetry: { isEnabled: false, recordInputs: false, recordOutputs: false },
  };
}

type Generate = (options: ReturnType<typeof request>) => Promise<{ object: unknown; usage: Usage }>;

export class AiSdkProvider implements AiProvider {
  private readonly logger = new Logger(AiSdkProvider.name);
  private readonly model: LanguageModel;
  private readonly provider: Options['provider'];
  private readonly modelName: string;
  private readonly timeoutMs: number;

  constructor(
    options: Options,
    private readonly clock: Clock,
    private readonly generate: Generate = (req) => generateObject(req),
  ) {
    // A validated server-side selection; do not fall back to SDK gateway/base URL environment variables.
    this.provider = options.provider;
    const model = createOpenAI({
      apiKey: options.apiKey,
      baseURL: options.provider === 'ilmu' ? options.baseURL : 'https://api.openai.com/v1',
      fetch: (url, init) =>
        globalThis.fetch(url, {
          ...init,
          ...(options.provider === 'ilmu' && { body: ilmuChatBody(init?.body) }),
          redirect: 'error',
        }),
    }).chat(options.model);
    // generateObject otherwise writes provider-supplied warnings to the global console.
    // Suppress only this adapter's warning channel; keep our allowlisted metadata log.
    this.model = wrapLanguageModel({
      model,
      middleware: {
        specificationVersion: 'v3',
        wrapGenerate: async ({ doGenerate }) => ({ ...(await doGenerate()), warnings: [] }),
      },
    });
    this.modelName = options.model;
    this.timeoutMs = options.timeoutMs;
  }

  async classifyScreen(input: ScreenCallInput): Promise<ScreenCallResult> {
    const start = this.clock.now().getTime();
    const controller = new AbortController();
    const signal = input.signal
      ? AbortSignal.any([controller.signal, input.signal])
      : controller.signal;
    const usage = { inputTokens: 0, outputTokens: 0 };
    let code: 'OK' | 'AI_INVALID_OUTPUT' | 'AI_PROVIDER_UNAVAILABLE' | 'VALIDATION_FAILED' = 'OK';
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let onAbort: (() => void) | undefined;
    try {
      if (signal.aborted) throw new AppException('AI_PROVIDER_UNAVAILABLE');
      const cancelled = new Promise<never>((_, reject) => {
        onAbort = () => reject(new AppException('AI_PROVIDER_UNAVAILABLE'));
        signal.addEventListener('abort', onAbort, { once: true });
      });
      return await Promise.race([this.classify(input, signal, usage), cancelled]);
    } catch (error) {
      code =
        error instanceof AppException &&
        (error.code === 'AI_INVALID_OUTPUT' || error.code === 'VALIDATION_FAILED')
          ? error.code
          : 'AI_PROVIDER_UNAVAILABLE';
      // Even SDK validation errors can carry the raw response and request body. Never chain them.
      throw new AppException(code);
    } finally {
      clearTimeout(timer);
      if (onAbort) signal.removeEventListener('abort', onAbort);
      this.logger.log({
        provider: this.provider,
        model: this.modelName,
        promptVersion: SCREEN_PROMPT_VERSION,
        latencyMs: this.clock.now().getTime() - start,
        ...usage,
        code,
      });
    }
  }

  private async classify(
    input: ScreenCallInput,
    signal: AbortSignal,
    usage: Required<Usage>,
  ): Promise<ScreenCallResult> {
    const req = request(this.provider, this.model, input, signal);
    let retried = false;
    const account = (tokens: Usage | undefined) => {
      usage.inputTokens += tokens?.inputTokens ?? 0;
      usage.outputTokens += tokens?.outputTokens ?? 0;
    };
    while (!signal.aborted) {
      try {
        if (input.authorizeAttempt) await input.authorizeAttempt();
        if (signal.aborted) break;
        const result = await this.generate(req);
        if (signal.aborted) break;
        account(result.usage);
        const parsed = ScreenClassificationSchema.safeParse(result.object);
        if (parsed.success) return { classification: parsed.data, ...usage };
      } catch (error) {
        if (!NoObjectGeneratedError.isInstance(error) || signal.aborted) throw error;
        account(error.usage);
        if (error.finishReason === 'content-filter' || error.finishReason === 'error') throw error;
      }
      if (retried) throw new AppException('AI_INVALID_OUTPUT');
      retried = true; // BR-AI-02: the sole retry is for malformed structured output.
    }
    throw new AppException('AI_PROVIDER_UNAVAILABLE');
  }
}
