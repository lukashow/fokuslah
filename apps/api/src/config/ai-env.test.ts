import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const base = {
  DATABASE_URL: 'postgres://127.0.0.1/test',
  REDIS_URL: 'redis://127.0.0.1',
  JWT_ACCESS_SECRET: 'z'.repeat(32),
};
const prod = {
  ...base,
  NODE_ENV: 'production',
  COOKIE_SECURE: 'true',
  CORS_ORIGINS: 'https://app.example',
  SMTP_URL: 'smtp://localhost',
  MAIL_FROM: 'team@app.example',
  VAPID_PUBLIC_KEY: 'public-fixture',
  VAPID_PRIVATE_KEY: 'private-fixture',
  FILE_ENCRYPTION_KEYS: '1:BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=',
  VAPID_SUBJECT: 'mailto:team@example.test',
};
const selected = {
  ...base,
  AI_PROVIDER: 'openai',
  OPENAI_API_KEY: 'fixture',
  AI_MODEL_SCREEN: 'vision-fixture',
  AI_PROVIDER_RETENTION_VERIFIED: 'true',
};
describe('AI dispatch configuration', () => {
  it('uses mock locally but leaves an unconfigured production deployment offline', () => {
    expect(parseEnv(base)).toMatchObject({
      AI_PROVIDER: 'mock',
      AI_TIMEOUT_MS: 15000,
      AI_QUOTA_SCREEN_CHECK: 600,
    });
    expect(parseEnv(prod).AI_PROVIDER).toBe('disabled');
    expect(() => parseEnv({ ...prod, AI_PROVIDER: 'mock' })).toThrow('AI_PROVIDER');
  });
  it('requires a selected model, server key and explicit retention attestation; errors expose field names only', () => {
    expect(parseEnv(selected).AI_PROVIDER).toBe('openai');
    for (const field of ['AI_MODEL_SCREEN', 'OPENAI_API_KEY', 'AI_PROVIDER_RETENTION_VERIFIED']) {
      expect(() => parseEnv({ ...selected, [field]: undefined })).toThrow(field);
    }
    expect(() => parseEnv({ ...selected, AI_PROVIDER_RETENTION_VERIFIED: 'false' })).toThrow(
      /^Invalid API environment: AI_PROVIDER_RETENTION_VERIFIED$/,
    );
  });
  it('defaults the text/JSON model to ilmu-glm-5.3-flash', () => {
    expect(parseEnv(base).AI_MODEL_TEXT).toBe('ilmu-glm-5.3-flash');
    expect(parseEnv({ ...base, AI_MODEL_TEXT: 'text-fixture' }).AI_MODEL_TEXT).toBe('text-fixture');
  });

  it('bounds the timeout and quota and rejects unconfigured provider names', () => {
    expect(parseEnv({ ...base, AI_QUOTA_SCREEN_CHECK: '42' }).AI_QUOTA_SCREEN_CHECK).toBe(42);
    for (const [field, value] of [
      ['AI_TIMEOUT_MS', '0'],
      ['AI_TIMEOUT_MS', '15001'],
      ['AI_QUOTA_SCREEN_CHECK', '-1'],
      ['AI_QUOTA_SCREEN_CHECK', '1.1'],
      ['AI_PROVIDER', 'custom'],
    ]) {
      expect(() => parseEnv({ ...base, [field]: value })).toThrow(field);
    }
  });

  const ilmu = {
    ...base,
    AI_PROVIDER: 'ilmu',
    ILMU_API_KEY: 'fixture',
    AI_PROVIDER_RETENTION_VERIFIED: 'true',
  };
  it('resolves ILMU defaults and explicit model and HTTPS endpoint only from server settings', () => {
    expect(
      parseEnv({ ...ilmu, AI_MODEL_SCREEN: '', OPENAI_BASE_URL: 'https://ambient.invalid' }),
    ).toMatchObject({
      AI_MODEL_SCREEN: 'ilmu-vision-v1.3',
      ILMU_API_BASE_URL: 'https://api.ilmu.ai/v1',
    });
    expect(parseEnv({ ...ilmu, AI_MODEL_SCREEN: 'ilmu' }).AI_MODEL_SCREEN).toBe('ilmu-vision-v1.3');
    expect(
      parseEnv({
        ...ilmu,
        AI_MODEL_SCREEN: 'reviewed',
        ILMU_API_BASE_URL: 'https://reviewed.invalid/v2',
      }),
    ).toMatchObject({
      AI_MODEL_SCREEN: 'reviewed',
      ILMU_API_BASE_URL: 'https://reviewed.invalid/v2',
    });
    for (const key of [undefined, '  ']) {
      expect(() => parseEnv({ ...ilmu, ILMU_API_KEY: key, OPENAI_API_KEY: 'other' })).toThrow(
        'ILMU_API_KEY',
      );
    }
    for (const flag of [undefined, 'false']) {
      expect(() => parseEnv({ ...ilmu, AI_PROVIDER_RETENTION_VERIFIED: flag })).toThrow(
        'AI_PROVIDER_RETENTION_VERIFIED',
      );
    }
  });

  const anthropic = {
    ...base,
    AI_PROVIDER: 'anthropic',
    ANTHROPIC_BASE_URL: 'https://gateway.example/v1',
    ANTHROPIC_API_KEY: 'fixture',
    ANTHROPIC_MODEL: 'custom-model',
    AI_PROVIDER_RETENTION_VERIFIED: 'true',
  };
  it.each([
    'http://api.example/v1',
    'https:example.com',
    'https://user:secret@private.invalid/v1',
    'https://private.invalid/?',
    'https://private.invalid/#x',
    'not-a-url',
  ])('rejects an unsafe override without echoing its value (%#)', (url) => {
    expect(() => parseEnv({ ...ilmu, ILMU_API_BASE_URL: url })).toThrow(
      /^Invalid API environment: ILMU_API_BASE_URL$/,
    );
    expect(() => parseEnv({ ...anthropic, ANTHROPIC_BASE_URL: url })).toThrow(
      /^Invalid API environment: ANTHROPIC_BASE_URL$/,
    );
  });

  it('requires the custom Anthropic gateway and resolves its model', () => {
    expect(parseEnv(anthropic).AI_MODEL_SCREEN).toBe('custom-model');
    expect(parseEnv({ ...anthropic, AI_MODEL_SCREEN: 'screen-model' }).AI_MODEL_SCREEN).toBe(
      'screen-model',
    );
    for (const field of [
      'ANTHROPIC_BASE_URL',
      'ANTHROPIC_API_KEY',
      'ANTHROPIC_MODEL',
      'AI_PROVIDER_RETENTION_VERIFIED',
    ]) {
      expect(() => parseEnv({ ...anthropic, [field]: undefined })).toThrow(field);
    }
  });
});
