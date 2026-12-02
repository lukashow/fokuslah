import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockProvider } from './mock.provider';
import { FakeClock } from '../../common/clock/clock';
import type { ScreenCallInput } from './ai-provider';
import { AiSdkProvider } from './ai-sdk.provider';
import { SCREEN_PROMPT_VERSION } from './prompts/screen-relevance.v2';

const secret = 'private-fixture-not-for-logs';
const input: ScreenCallInput = {
  context: { intendedActivity: secret, category: 'STUDY', tasks: [], targets: [] },
  image: Uint8Array.of(255, 216, 255, 217),
};
const options = { apiKey: 'test-not-a-key', model: 'gpt-4o-mini', timeoutMs: 15_000 };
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

  it('turns a second malformed output into a catalog error with no vendor cause, text or request body', async () => {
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
  });

  it.each([400, 429, 500, 503])('does not retry or forward an HTTP %i response', async (status) => {
    const transport = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(secret, { status }));
    await expect(new AiSdkProvider(options, clock).classifyScreen(input)).rejects.toMatchObject({
      code: 'AI_PROVIDER_UNAVAILABLE',
      details: undefined,
    });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(vi.mocked(Logger.prototype.log).mock.calls)).not.toContain(secret);
  });

  it('shares one deadline across validation retry and aborts a hung provider', async () => {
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
  });

  it('does not dispatch a cancelled call and propagates cancellation to an in-flight SDK call', async () => {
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
  });
});
