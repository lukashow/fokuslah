import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv, parseEnv } from './env';

afterEach(() => vi.unstubAllEnvs());

const required = { DATABASE_URL: 'postgresql://localhost/db', REDIS_URL: 'redis://localhost:6379' };
// JWT_ACCESS_SECRET has no default, so every local fixture supplies one.
const local = { ...required, JWT_ACCESS_SECRET: 'l'.repeat(32) };
const prodExtras = {
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  SMTP_URL: 'smtp://localhost:1025',
  MAIL_FROM: 'Fokuslah! <no-reply@fokuslah.local>',
  COOKIE_SECURE: 'true',
  VAPID_PUBLIC_KEY: 'public-fixture',
  VAPID_PRIVATE_KEY: 'private-fixture',
  FILE_ENCRYPTION_KEYS: '1:BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=',
  VAPID_SUBJECT: 'mailto:team@example.test',
};

describe('API configuration', () => {
  it('leaves public mailbox linking off even when Settings linking is enabled', () => {
    expect(parseEnv({ ...local, FEATURE_FIREBASE_ACCOUNT_LINKING: 'true' })).toMatchObject({
      FEATURE_FIREBASE_ACCOUNT_LINKING: true,
      FEATURE_FIREBASE_MAILBOX_LINKING: false,
    });
  });

  it('keeps browser and Android enforcement independently off by default', () => {
    expect(parseEnv(local)).toMatchObject({
      FEATURE_BROWSER_ENFORCEMENT: false,
      FEATURE_ENFORCEMENT: false,
    });
    expect(parseEnv({ ...local, FEATURE_BROWSER_ENFORCEMENT: 'true' }).FEATURE_ENFORCEMENT).toBe(
      false,
    );
    expect(parseEnv({ ...local, FEATURE_ENFORCEMENT: 'true' }).FEATURE_BROWSER_ENFORCEMENT).toBe(
      false,
    );
  });
  it('defaults local origins and disables Swagger in production', () => {
    expect(parseEnv(local).CORS_ORIGINS).toEqual(['http://localhost:3000']);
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
    expect(() => parseEnv({ ...local, CORS_ORIGINS: value })).toThrow('CORS_ORIGINS');
  });

  it('fails closed on invalid flags, protocols and production short timers without echoing inputs', () => {
    expect(() => parseEnv({ ...required, DATABASE_URL: 'postgres:db' })).toThrow('DATABASE_URL');
    expect(() => parseEnv({ ...required, REDIS_URL: 'redis:cache' })).toThrow('REDIS_URL');
    expect(() => parseEnv({ ...required, WORKERS_ENABLED: 'yes' })).toThrow('WORKERS_ENABLED');
    expect(() => parseEnv({ ...local, DATABASE_URL: 'https://user:private@localhost/db' })).toThrow(
      /^Invalid API environment: DATABASE_URL$/,
    );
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

  it('requires each VAPID field in production', () => {
    for (const field of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const) {
      expect(() =>
        parseEnv({
          ...required,
          NODE_ENV: 'production',
          CORS_ORIGINS: 'https://app.example',
          ...prodExtras,
          [field]: undefined,
        }),
      ).toThrow(field);
    }
  });

  it('requires an access secret everywhere and secure cookies in production', () => {
    expect(() => parseEnv(required)).toThrow('JWT_ACCESS_SECRET');
    expect(() =>
      parseEnv({ ...required, NODE_ENV: 'production', CORS_ORIGINS: 'https://app.example' }),
    ).toThrow('JWT_ACCESS_SECRET');
    expect(() =>
      parseEnv({
        ...required,
        NODE_ENV: 'production',
        CORS_ORIGINS: 'https://app.example',
        ...prodExtras,
        JWT_ACCESS_SECRET: 'dev-only-access-secret-0000000000000000',
      }),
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
    expect(parseEnv({ ...local, NODE_ENV: 'test' }).BCRYPT_COST).toBe(4);
    expect(parseEnv(local).BCRYPT_COST).toBe(12);
    expect(() => parseEnv({ ...local, JWT_ACCESS_SECRET: 'short' })).toThrow('JWT_ACCESS_SECRET');
    expect(parseEnv({ ...local, JWT_ACCESS_TTL: '30m' }).JWT_ACCESS_TTL).toBe('30m');
    expect(() => parseEnv({ ...local, JWT_ACCESS_TTL: '15x' })).toThrow('JWT_ACCESS_TTL');
  });

  describe('Firebase Auth Emulator', () => {
    const enabled = {
      ...local,
      FEATURE_FIREBASE_AUTH: 'true',
      FIREBASE_AUTH_PROJECT_ID: 'demo-fokuslah',
    };

    it.each(['', '127.0.0.1:9099'])(
      'rejects any production host even with flags off (%j)',
      (host) => {
        expect(() =>
          parseEnv({ ...local, NODE_ENV: 'production', FIREBASE_AUTH_EMULATOR_HOST: host }),
        ).toThrow(/^Invalid API environment: FIREBASE_AUTH_EMULATOR_HOST$/);
      },
    );

    it('rejects the production host before the OpenAPI environment shortcut', () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('OPENAPI_GENERATE', '1');
      vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099');
      expect(loadEnv).toThrow(/^Invalid API environment: FIREBASE_AUTH_EMULATOR_HOST$/);
    });

    it.each([
      'example.test:9099',
      '127.0.0.2:9099',
      'http://127.0.0.1:9099',
      '127.0.0.1:9099/path',
      'localhost:65536',
      'localhost:0',
      'localhost:9099' + '\n',
      'localhost',
      'localhost.:9099',
      '',
    ])('rejects invalid or non-loopback hosts: %j', (host) => {
      expect(() => parseEnv({ ...local, FIREBASE_AUTH_EMULATOR_HOST: host })).toThrow(
        /^Invalid API environment: FIREBASE_AUTH_EMULATOR_HOST$/,
      );
    });

    it.each(['development', 'test'])('requires credentials without an emulator in %s', (mode) => {
      expect(() => parseEnv({ ...enabled, NODE_ENV: mode })).toThrow(
        'FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64',
      );
      for (const host of ['127.0.0.1:9099', 'localhost:9099']) {
        const emulator = { ...enabled, NODE_ENV: mode, FIREBASE_AUTH_EMULATOR_HOST: host };
        expect(parseEnv(emulator).FIREBASE_AUTH_EMULATOR_HOST).toBe(host);
        expect(parseEnv(emulator).FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64).toBeUndefined();
        expect(() => parseEnv({ ...emulator, FIREBASE_AUTH_PROJECT_ID: undefined })).toThrow(
          'FIREBASE_AUTH_PROJECT_ID',
        );
      }
    });

    it('requires cloud credentials in production even with matching project and Web origin', () => {
      const production = {
        ...enabled,
        ...prodExtras,
        NODE_ENV: 'production',
        CORS_ORIGINS: 'https://app.example',
        WEB_APP_URL: 'https://app.example',
      };
      expect(() => parseEnv(production)).toThrow('FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64');
      expect(
        parseEnv({ ...production, FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64: 'fixture' })
          .FIREBASE_AUTH_EMULATOR_HOST,
      ).toBeUndefined();
    });
  });

  it('treats blank FCM_SERVICE_ACCOUNT_JSON_BASE64 from .env as unset', () => {
    expect(
      parseEnv({ ...local, FCM_SERVICE_ACCOUNT_JSON_BASE64: '   ' })
        .FCM_SERVICE_ACCOUNT_JSON_BASE64,
    ).toBeUndefined();
    expect(
      parseEnv({ ...local, FCM_SERVICE_ACCOUNT_JSON_BASE64: ' e30= ' })
        .FCM_SERVICE_ACCOUNT_JSON_BASE64,
    ).toBe('e30=');
  });
});
