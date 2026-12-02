import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../common/clock/clock';
import { parseEnv } from '../../config/env';
import { AI_PROVIDER, type ScreenCallInput } from './ai-provider';
import { createScreenProvider } from './ai.module';
import { MockProvider } from './mock.provider';
import { QuotaService } from './quota.service';
import { ScreenAiService } from './screen-ai.service';

const input: ScreenCallInput = {
  context: { intendedActivity: '[mock:irrelevant]', category: 'STUDY', tasks: [], targets: [] },
  image: new Uint8Array([1]),
};
const base = {
  DATABASE_URL: 'postgres://127.0.0.1/test',
  REDIS_URL: 'redis://127.0.0.1',
  JWT_ACCESS_SECRET: 'z'.repeat(32),
};
describe('metered AI dispatch', () => {
  it('selects the local mock, and fails closed without a configured production provider', async () => {
    const clock = new FakeClock();
    expect(createScreenProvider(parseEnv(base), clock)).toBeInstanceOf(MockProvider);
    await expect(
      createScreenProvider(
        parseEnv({
          ...base,
          NODE_ENV: 'production',
          CORS_ORIGINS: 'https://app.example',
          COOKIE_SECURE: 'true',
          SMTP_URL: 'smtp://localhost',
          MAIL_FROM: 'team@app.example',
          VAPID_PUBLIC_KEY: 'public-fixture',
          VAPID_PRIVATE_KEY: 'private-fixture',
          FILE_ENCRYPTION_KEYS: '1:BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=',
          VAPID_SUBJECT: 'mailto:team@example.test',
        }),
        clock,
      ).classifyScreen(input),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
  });
  it('admits the authenticated owner before invoking the provider; only parsed verdict and quota escape', async () => {
    const signal = new AbortController().signal;
    const provider = new MockProvider();
    const classify = vi.spyOn(provider, 'classifyScreen');
    const runScreenCheck = vi.fn(
      async (_owner: string, call: (s: AbortSignal) => Promise<{ value: unknown }>) => {
        expect(classify).not.toHaveBeenCalled();
        const result = await call(signal);
        return { value: result.value, quota: { used: 1, limit: 600 } };
      },
    );
    const module = await Test.createTestingModule({
      providers: [
        ScreenAiService,
        { provide: AI_PROVIDER, useValue: provider },
        { provide: QuotaService, useValue: { runScreenCheck } },
      ],
    }).compile();
    try {
      const consent = new AbortController();
      const result = await module
        .get(ScreenAiService)
        .classify('owner', { ...input, signal: consent.signal });
      expect(runScreenCheck).toHaveBeenCalledWith('owner', expect.any(Function), consent.signal);
      expect(classify).toHaveBeenCalledWith({ ...input, signal });
      expect(result).toEqual({
        classification: {
          relevance: 'IRRELEVANT',
          reasonCode: 'ENTERTAINMENT_CONTENT',
          confidence: 0.9,
          category: 'ENTERTAINMENT',
        },
        quota: { used: 1, limit: 600 },
      });
    } finally {
      await module.close();
    }
  });
});
