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
});
