import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { MockProvider } from './mock.provider';
import { parseEnv } from '../../config/env';
import { createScreenProvider } from './ai.module';
import { FakeClock } from '../../common/clock/clock';
import type { ScreenCallInput } from './ai-provider';
import { AiSdkProvider } from './ai-sdk.provider';
import { SCREEN_PROMPT_VERSION } from './prompts/screen-relevance.v2';

const secret = 'private-fixture-not-for-logs';
const input: ScreenCallInput = {
  context: { intendedActivity: secret, category: 'STUDY', tasks: [], targets: [] },
  image: Uint8Array.of(255, 216, 255, 217),
};
const options = {
  provider: 'openai' as const,
  apiKey: 'test-not-a-key',
  model: 'gpt-4o-mini',
  timeoutMs: 15_000,
};
const ilmu = {
  ...options,
  provider: 'ilmu' as const,
  model: 'reviewed-vision',
  apiKey: 'ilmu-fixture-only',
  baseURL: 'https://reviewed.invalid/v1',
};
const anthropic = {
  ...options,
  provider: 'anthropic' as const,
  model: 'custom-anthropic-model',
  textModel: 'ilmu-glm-5.3-flash',
  apiKey: 'anthropic-fixture-only',
  baseURL: 'https://gateway.invalid/v1',
};
const verdict = {
  relevance: 'RELEVANT',
  category: null,
  confidence: 0.88,
  reasonCode: 'MATCHES_ACTIVITY',
};
const usage = { inputTokens: 7, outputTokens: 5 };
function response(content: string) {
  return new Response(
    JSON.stringify({
      id: 'offline',
      created: 1,
      model: options.model,
      object: 'chat.completion',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 7, completion_tokens: 5, total_tokens: 12 },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}
const clock = new FakeClock();

describe('AiSdkProvider (offline)', () => {
  it('rejects oversized mandatory context identically before dispatch in both adapters', async () => {
    const generate = vi.fn();
    const oversized = {
      ...input,
      context: { ...input.context, intendedActivity: '私密'.repeat(600) },
    };
    for (const provider of [new MockProvider(), new AiSdkProvider(options, clock, generate)]) {
      await expect(provider.classifyScreen(oversized)).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
        message: 'The request is invalid.',
      });
    }
    expect(generate).not.toHaveBeenCalled();
  });
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('passes only a single in-memory JPEG and minimized prompt; SDK telemetry and SDK retries are off', async () => {
    const generate = vi.fn(async () => ({ object: verdict, usage }));
    const provider = new AiSdkProvider(options, clock, generate);
    await expect(provider.classifyScreen(input)).resolves.toEqual({
      classification: verdict,
      ...usage,
    });
    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({
        maxRetries: 0,
        experimental_telemetry: { isEnabled: false, recordInputs: false, recordOutputs: false },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: expect.stringContaining(secret) },
              { type: 'image', image: input.image, mediaType: 'image/jpeg' },
            ],
          },
        ],
      }),
    );
    expect(Logger.prototype.log).toHaveBeenCalledExactlyOnceWith({
      provider: 'openai',
      model: options.model,
      promptVersion: SCREEN_PROMPT_VERSION,
      latencyMs: 0,
      ...usage,
      code: 'OK',
    });
  });

  it('uses the direct OpenAI chat endpoint, disables storage and retries one invalid SDK result within one logical check', async () => {
    const transport = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response(secret))
      .mockResolvedValueOnce(response(JSON.stringify(verdict)));
    const provider = new AiSdkProvider(options, clock);
    await expect(provider.classifyScreen(input)).resolves.toEqual({
      classification: verdict,
      inputTokens: 14,
      outputTokens: 10,
    });
    expect(transport).toHaveBeenCalledTimes(2);
    const [url, init] = transport.mock.calls[0]!;
    expect(String(url)).toBe('https://api.openai.com/v1/chat/completions');
    expect(init?.redirect).toBe('error');
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: options.model,
      store: false,
      response_format: { type: 'json_schema', json_schema: { strict: true } },
    });
  });

  it('dispatches through the custom Anthropic gateway and logs its own provider/model', async () => {
    const generate = vi.fn(async () => ({ object: verdict, usage }));
    await expect(
      new AiSdkProvider(anthropic, clock, generate).classifyScreen(input),
    ).resolves.toEqual({
      classification: verdict,
      ...usage,
    });
    expect(Logger.prototype.log).toHaveBeenCalledExactlyOnceWith({
      provider: 'anthropic',
      model: anthropic.model,
      promptVersion: SCREEN_PROMPT_VERSION,
      latencyMs: 0,
      ...usage,
      code: 'OK',
    });
  });

  it('generates schema-validated JSON with the configured text model and delimited data', async () => {
    const schema = z.object({ subject: z.string() });
    const generateJson = vi.fn(async () => ({
      object: { subject: 'focus' },
      usage: { inputTokens: 3, outputTokens: 4 },
    }));
    const provider = new AiSdkProvider(anthropic, clock, undefined, generateJson);
    await expect(
      provider.generateJson({ schema, prompt: 'Summarize it', data: { seed: 1 } }),
    ).resolves.toEqual({ object: { subject: 'focus' }, inputTokens: 3, outputTokens: 4 });
    expect(generateJson).toHaveBeenCalledWith(
      expect.objectContaining({
        schema,
        maxRetries: 0,
        prompt: expect.stringContaining('<<<DATA>>>'),
        experimental_telemetry: { isEnabled: false, recordInputs: false, recordOutputs: false },
      }),
    );
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'anthropic',
        model: 'ilmu-glm-5.3-flash',
        kind: 'json',
        code: 'OK',
      }),
    );
  });

  it('isolates the ILMU destination, authorization and serialized schema on both attempts', async () => {
    vi.stubEnv('OPENAI_BASE_URL', 'https://ambient.invalid');
    vi.stubEnv('OPENAI_API_KEY', 'ambient-fixture');
    const transport = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response(secret))
      .mockResolvedValueOnce(response(JSON.stringify(verdict)));
    await expect(new AiSdkProvider(ilmu, clock).classifyScreen(input)).resolves.toEqual({
      classification: verdict,
      inputTokens: 14,
      outputTokens: 10,
    });
    expect(transport).toHaveBeenCalledTimes(2);
    for (const [url, init] of transport.mock.calls) {
      expect(String(url)).toBe(ilmu.baseURL + '/chat/completions');
      expect(init?.redirect).toBe('error');
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer ' + ilmu.apiKey);
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({
        model: ilmu.model,
        response_format: { type: 'json_schema', json_schema: { schema: { type: 'object' } } },
      });
      expect(body).not.toHaveProperty('store');
      expect(body.response_format.json_schema).not.toHaveProperty('strict');
    }
    expect(Logger.prototype.log).toHaveBeenCalledExactlyOnceWith({
      provider: 'ilmu',
      model: ilmu.model,
      promptVersion: SCREEN_PROMPT_VERSION,
      latencyMs: 0,
      inputTokens: 14,
      outputTokens: 10,
      code: 'OK',
    });
  });

  it('sends high effort only for opted-in ILMU text calls, even when screening uses the same model', async () => {
    const model = 'ilmu-glm-5.3-flash';
    const schema = z.object({ subject: z.string() });
    const json = JSON.stringify({ subject: 'task' });
    const transport = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(response(json))
      .mockResolvedValueOnce(response(JSON.stringify(verdict)))
      .mockResolvedValueOnce(response(json));
    const provider = new AiSdkProvider({ ...ilmu, model, textModel: model }, clock);
    await provider.generateJson({ schema, prompt: 'Task', reasoningEffort: 'high' });
    await provider.classifyScreen(input);
    await provider.generateJson({ schema, prompt: 'Unchanged text caller' });
    expect(
      transport.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).reasoning_effort),
    ).toEqual(['high', 'low', 'low']);
  });

  it('preserves the default when the configured ILMU text model does not support high effort', async () => {
    const schema = z.object({ subject: z.string() });
    const transport = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => response(JSON.stringify({ subject: 'task' })));
    const provider = new AiSdkProvider({ ...ilmu, textModel: 'non-reasoning-fixture' }, clock);
    await provider.generateJson({ schema, prompt: 'Task', reasoningEffort: 'high' });
    expect(JSON.parse(String(transport.mock.calls[0]?.[1]?.body))).not.toHaveProperty(
      'reasoning_effort',
    );
  });

  it('rechecks authorization before a schema retry and never sends an image after revocation', async () => {
    let revoked = false;
    const transport = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      revoked = true;
      return response('invalid structured verdict');
    });
    const authorizeAttempt = vi.fn(async () => {
      if (revoked) throw new Error('consent revoked');
    });
    await expect(
      new AiSdkProvider(ilmu, clock).classifyScreen({ ...input, authorizeAttempt }),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
    expect(authorizeAttempt).toHaveBeenCalledTimes(2);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('dispatches the configured ILMU default model and logs its resolved identity without fallback on redirect', async () => {
    const env = parseEnv({
      DATABASE_URL: 'postgres://localhost/test',
      REDIS_URL: 'redis://localhost',
      JWT_ACCESS_SECRET: 's'.repeat(32),
      AI_PROVIDER: 'ilmu',
      ILMU_API_KEY: 'ilmu-test',
      OPENAI_API_KEY: 'wrong-key',
      AI_PROVIDER_RETENTION_VERIFIED: 'true',
    });
    const transport = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(secret, { status: 307, headers: { location: 'https://other.invalid' } }),
      );
    await expect(createScreenProvider(env, clock).classifyScreen(input)).rejects.toMatchObject({
      code: 'AI_PROVIDER_UNAVAILABLE',
      details: undefined,
    });
    expect(transport).toHaveBeenCalledTimes(1);
    const [url, init] = transport.mock.calls[0]!;
    expect(String(url)).toBe('https://api.ilmu.ai/v1/chat/completions');
    expect(init?.redirect).toBe('error');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer ilmu-test');
    expect(JSON.parse(String(init?.body))).toHaveProperty('model', 'ilmu-vision-v1.3');
    expect(Logger.prototype.log).toHaveBeenCalledExactlyOnceWith({
      provider: 'ilmu',
      model: env.AI_MODEL_SCREEN,
      promptVersion: SCREEN_PROMPT_VERSION,
      latencyMs: 0,
      inputTokens: 0,
      outputTokens: 0,
      code: 'AI_PROVIDER_UNAVAILABLE',
      upstreamStatus: 307,
      errorName: 'AI_APICallError',
    });
  });

  it.each([options, ilmu])(
    'turns a second malformed output into a content-free catalog error ($provider)',
    async (options) => {
      const transport = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async () => response(secret));
      const provider = new AiSdkProvider(options, clock);
      const error = await provider.classifyScreen(input).catch((e: unknown) => e);
      expect(error).toMatchObject({
        name: 'AppException',
        code: 'AI_INVALID_OUTPUT',
        details: undefined,
      });
      expect(error).not.toHaveProperty('cause');
      expect(transport).toHaveBeenCalledTimes(2);
      expect(JSON.stringify([error, vi.mocked(Logger.prototype.log).mock.calls])).not.toContain(
        secret,
      );
    },
  );

  it.each([400, 429, 500, 503])('does not retry or forward an HTTP %i response', async (status) => {
    const transport = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(secret, { status }));
    await expect(new AiSdkProvider(options, clock).classifyScreen(input)).rejects.toMatchObject({
      code: 'AI_PROVIDER_UNAVAILABLE',
      details: undefined,
    });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'AI_PROVIDER_UNAVAILABLE', upstreamStatus: status }),
    );
    expect(JSON.stringify(vi.mocked(Logger.prototype.log).mock.calls)).not.toContain(secret);
  });

  it.each([options, ilmu])(
    'shares one deadline across validation retry and aborts a hung provider ($provider)',
    async (options) => {
      vi.useFakeTimers();
      let observed: AbortSignal | undefined;
      let calls = 0;
      const provider = new AiSdkProvider(options, clock, async (req) => {
        observed = req.abortSignal;
        if (++calls === 1) {
          await new Promise((resolve) => setTimeout(resolve, 10_000));
          return { object: { reason: secret }, usage };
        }
        return new Promise(() => {});
      });
      const result = expect(provider.classifyScreen(input)).rejects.toMatchObject({
        code: 'AI_PROVIDER_UNAVAILABLE',
      });
      await vi.advanceTimersByTimeAsync(options.timeoutMs - 1);
      expect(calls).toBe(2);
      expect(observed?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await result;
      expect(observed?.aborted).toBe(true);
    },
  );

  it.each([options, ilmu])(
    'does not dispatch a cancelled call and propagates cancellation ($provider)',
    async (options) => {
      const pending = vi.fn(async () => new Promise<never>(() => {}));
      const provider = new AiSdkProvider(options, clock, pending);
      const control = new AbortController();
      const job = provider.classifyScreen({ ...input, signal: control.signal });
      control.abort();
      await expect(job).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
      await expect(
        provider.classifyScreen({ ...input, signal: control.signal }),
      ).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
      expect(pending).toHaveBeenCalledTimes(1);
    },
  );
});
