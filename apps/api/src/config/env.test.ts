import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const required = { DATABASE_URL: 'postgresql://localhost/db', REDIS_URL: 'redis://localhost:6379' };

describe('API configuration', () => {
  it('defaults local origins and disables Swagger in production', () => {
    expect(parseEnv(required).CORS_ORIGINS).toEqual(['http://localhost:3000']);
    const env = parseEnv({
      ...required,
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://app.example, https://web.example',
    });
    expect(env.CORS_ORIGINS).toEqual(['https://app.example', 'https://web.example']);
    expect(env.SWAGGER_ENABLED).toBe(false);
  });

  it.each([
    '*',
    'https://*.example',
    'https://user:secret@example.com',
    'https://app.example/path',
    'null',
  ])('rejects an unsafe origin: %s', (value) => {
    expect(() => parseEnv({ ...required, CORS_ORIGINS: value })).toThrow('CORS_ORIGINS');
  });

  it('fails closed on invalid flags, protocols and production short timers without echoing inputs', () => {
    expect(() => parseEnv({ ...required, DATABASE_URL: 'postgres:db' })).toThrow('DATABASE_URL');
    expect(() => parseEnv({ ...required, REDIS_URL: 'redis:cache' })).toThrow('REDIS_URL');
    expect(() => parseEnv({ ...required, WORKERS_ENABLED: 'yes' })).toThrow('WORKERS_ENABLED');
    expect(() =>
      parseEnv({ ...required, DATABASE_URL: 'https://user:private@localhost/db' }),
    ).toThrow(/^Invalid API environment: DATABASE_URL$/);
    expect(() =>
      parseEnv({
        ...required,
        NODE_ENV: 'production',
        CORS_ORIGINS: 'https://app.example',
        E2E_SHORT_TIMERS: '1',
      }),
    ).toThrow('E2E_SHORT_TIMERS');
  });
});
