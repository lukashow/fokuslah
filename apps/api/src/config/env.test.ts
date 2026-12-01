import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const required = { DATABASE_URL: 'postgresql://localhost/db', REDIS_URL: 'redis://localhost:6379' };
const prodExtras = {
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  SMTP_URL: 'smtp://localhost:1025',
  MAIL_FROM: 'Fokuslah! <no-reply@fokuslah.local>',
  COOKIE_SECURE: 'true',
};

describe('API configuration', () => {
  it('defaults local origins and disables Swagger in production', () => {
    expect(parseEnv(required).CORS_ORIGINS).toEqual(['http://localhost:3000']);
    const env = parseEnv({
      ...required,
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://app.example, https://web.example',
      ...prodExtras,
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
        ...prodExtras,
      }),
    ).toThrow('E2E_SHORT_TIMERS');
  });

  it('requires auth secrets and secure cookies in production and keeps test bcrypt cost low', () => {
    expect(() =>
      parseEnv({ ...required, NODE_ENV: 'production', CORS_ORIGINS: 'https://app.example' }),
    ).toThrow('JWT_ACCESS_SECRET');
    expect(() =>
      parseEnv({
        ...required,
        NODE_ENV: 'production',
        CORS_ORIGINS: 'https://app.example',
        ...prodExtras,
        COOKIE_SECURE: 'false',
      }),
    ).toThrow('COOKIE_SECURE');
    expect(() =>
      parseEnv({
        ...required,
        NODE_ENV: 'production',
        CORS_ORIGINS: 'https://app.example',
        ...prodExtras,
        BCRYPT_COST: '4',
      }),
    ).toThrow('BCRYPT_COST');
    expect(parseEnv({ ...required, NODE_ENV: 'test' }).BCRYPT_COST).toBe(4);
    expect(parseEnv({ ...required }).BCRYPT_COST).toBe(12);
    expect(() => parseEnv({ ...required, JWT_ACCESS_SECRET: 'short' })).toThrow(
      'JWT_ACCESS_SECRET',
    );
    expect(parseEnv({ ...required, JWT_ACCESS_TTL: '30m' }).JWT_ACCESS_TTL).toBe('30m');
    expect(() => parseEnv({ ...required, JWT_ACCESS_TTL: '15x' })).toThrow('JWT_ACCESS_TTL');
  });
});
