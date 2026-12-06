import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { AI_QUOTA_SCREEN_CHECK, AI_SCREEN_TIMEOUT_MS } from '@fokuslah/shared';
import { z } from 'zod';

export const API_ENV = Symbol('API_ENV');

function workspaceRoot(): string {
  let dir = __dirname;
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) {
    const parent = dirname(dir);
    if (parent === dir) return process.cwd(); // standalone deployment
    dir = parent;
  }
  return dir;
}

const flag = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === '1' || value === 'true');

// Treat the override as a credential destination, not an arbitrary URL to repair.
const httpsBase = z.string().refine((value) => {
  if (!/^https:\/\/[^/@?#\\\s]+(?:\/[^?#\\\s]*)?$/.test(value)) return false;
  return URL.canParse(value) && Boolean(new URL(value).hostname);
});
// Express `trust proxy` accepts a boolean, a hop count or an IP/subnet list.
// Keep the raw string for a list, convert the common scalar forms.
const trustProxy = z
  .string()
  .trim()
  .min(1)
  .default('loopback')
  .transform((value): boolean | number | string => {
    if (value === 'true' || value === '1') return true;
    if (value === 'false' || value === '0') return false;
    if (/^\d+$/.test(value)) return Number(value);
    return value;
  });
const origin = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return (
      ['http:', 'https:', 'chrome-extension:', 'moz-extension:'].includes(url.protocol) &&
      Boolean(url.hostname) &&
      !url.hostname.includes('*') &&
      value === `${url.protocol}//${url.host}`
    );
  } catch {
    return false;
  }
});

// Validate only configuration consumed by this WP. Domain secrets are not needed to serve health.
const duration = z
  .string()
  .regex(/^\d+[smhd]$/, "Expected a duration like '15m' or '30d'")
  .transform((value) => value);
const firebaseAuthEmulatorHost = z.string().refine((value) => {
  const match = /^(?:127\.0\.0\.1|localhost):([1-9][0-9]{0,4})$/.exec(value);
  return match?.[0] === value && Number(match[1]) <= 65535;
});

function rejectProductionAuthEmulator(input: Record<string, string | undefined>): void {
  // Firebase Admin reads this process setting itself, independently of the broker flag.
  if (input.NODE_ENV === 'production' && input.FIREBASE_AUTH_EMULATOR_HOST !== undefined)
    throw new Error('Invalid API environment: FIREBASE_AUTH_EMULATOR_HOST');
}

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    // Reverse-proxy hops trusted for X-Forwarded-For. Per-IP rate limits key on
    // `req.ip`, so an untrusted proxy silently collapses every client into one bucket.
    TRUST_PROXY: trustProxy,
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, hostname: /.+/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/, hostname: /.+/ }),
    FILE_STORAGE_DIR: z.string().trim().min(1).default('./fokuslah-data'),
    FILE_ENCRYPTION_KEYS: z.string().trim().optional(),
    FILE_ENCRYPTION_ACTIVE_KEY_VERSION: z.coerce.number().int().min(0).max(255).default(1),
    CORS_ORIGINS: z
      .string()
      .transform((raw) => raw.split(',').map((item) => item.trim()))
      .pipe(z.array(origin))
      .optional(),
    LOG_LEVEL: z.enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace']).optional(),
    WORKERS_ENABLED: flag.default(true),
    OPENAPI_GENERATE: flag.default(false),
    SWAGGER_ENABLED: flag.optional(),
    E2E_SHORT_TIMERS: flag.default(false),
    AI_PROVIDER: z.enum(['mock', 'openai', 'ilmu', 'anthropic']).optional(),
    AI_MODEL_SCREEN: z.string().trim().optional(),
    /** Text/JSON generation model for AI-integration features. */
    AI_MODEL_TEXT: z.string().trim().default('ilmu-glm-5.3-flash'),
    OPENAI_API_KEY: z.string().trim().optional(),
    ILMU_API_KEY: z.string().trim().optional(),
    ILMU_API_BASE_URL: httpsBase.default('https://api.ilmu.ai/v1'),
    // Custom Anthropic-format gateway: base URL, key and model are operator settings.
    ANTHROPIC_BASE_URL: httpsBase.optional(),
    ANTHROPIC_API_KEY: z.string().trim().optional(),
    ANTHROPIC_MODEL: z.string().trim().optional(),
    AI_PROVIDER_RETENTION_VERIFIED: flag.default(false),
    AI_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .max(AI_SCREEN_TIMEOUT_MS)
      .default(AI_SCREEN_TIMEOUT_MS),
    AI_QUOTA_SCREEN_CHECK: z.coerce
      .number()
      .int()
      .nonnegative()
      .max(2147483647)
      .default(AI_QUOTA_SCREEN_CHECK),
    FEATURE_BROWSER_ENFORCEMENT: flag.default(false),
    FEATURE_ENFORCEMENT: flag.default(false),
    // Auth (architecture/auth.md §5). Always required: a shared default would
    // leave any deployment that forgot to set one with forgeable access tokens.
    JWT_ACCESS_SECRET: z
      .string()
      .refine((value) => Buffer.byteLength(value, 'utf8') >= 32, 'Expected at least 32 bytes'),
    JWT_ACCESS_TTL: duration.default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    COOKIE_SECURE: flag.default(false),
    TERMS_VERSION: z.string().trim().min(1).default('2026-11-01'),
    BCRYPT_COST: z.coerce.number().int().min(4).max(13).optional(),
    // Transactional email (notifications FR-NTF-05); Mailpit in dev/test.
    SMTP_URL: z.url({ protocol: /^smtps?$/, hostname: /.+/ }).optional(),
    MAIL_FROM: z.string().trim().min(3).optional(),
    WEB_APP_URL: z.url({ protocol: /^https?$/, hostname: /.+/ }).default('http://localhost:3000'),
    VAPID_PUBLIC_KEY: z.string().trim().min(1).optional(),
    VAPID_PRIVATE_KEY: z.string().trim().min(1).optional(),
    VAPID_SUBJECT: z.string().trim().min(3).optional(),
    FEATURE_FIREBASE_AUTH: flag.default(false),
    FEATURE_FIREBASE_ACCOUNT_LINKING: flag.default(false),
    FEATURE_FIREBASE_MAILBOX_LINKING: flag.default(false),
    FEATURE_FIREBASE_MAILBOX_RESUME: flag.default(false),
    FEATURE_FIREBASE_EMAIL_SIGN_IN: flag.default(false),
    MAILBOX_GOOGLE_CLIENT_ID: z.string().trim().min(1).optional(),
    MAILBOX_GOOGLE_CLIENT_SECRET: z.string().trim().min(1).optional(),
    MAILBOX_GITHUB_CLIENT_ID: z.string().trim().min(1).optional(),
    MAILBOX_GITHUB_CLIENT_SECRET: z.string().trim().min(1).optional(),
    FEATURE_FIREBASE_GITHUB_EMAIL_PROOF: flag.default(false),
    FIREBASE_AUTH_EMULATOR_HOST: firebaseAuthEmulatorHost.optional(),
    FIREBASE_AUTH_PROJECT_ID: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .string()
        .trim()
        .regex(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/)
        .optional(),
    ),
    FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64: z
      .string()
      .trim()
      .transform((value) => value || undefined)
      .optional(),
    FCM_SERVICE_ACCOUNT_JSON_BASE64: z
      .string()
      .trim()
      .transform((value) => (value === '' ? undefined : value))
      .optional(),
  })
  .superRefine((env, ctx) => {
    if (['openai', 'ilmu', 'anthropic'].includes(env.AI_PROVIDER ?? '')) {
      const fields =
        env.AI_PROVIDER === 'openai'
          ? (['OPENAI_API_KEY', 'AI_MODEL_SCREEN', 'AI_PROVIDER_RETENTION_VERIFIED'] as const)
          : env.AI_PROVIDER === 'ilmu'
            ? (['ILMU_API_KEY', 'AI_PROVIDER_RETENTION_VERIFIED'] as const)
            : ([
                'ANTHROPIC_BASE_URL',
                'ANTHROPIC_API_KEY',
                'ANTHROPIC_MODEL',
                'AI_PROVIDER_RETENTION_VERIFIED',
              ] as const);
      for (const field of fields) {
        if (!env[field])
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: 'required for real screen classification',
          });
      }
    }
    if (env.FEATURE_FIREBASE_AUTH) {
      if (!env.FIREBASE_AUTH_PROJECT_ID)
        ctx.addIssue({
          code: 'custom',
          path: ['FIREBASE_AUTH_PROJECT_ID'],
          message: 'required for Firebase Web broker',
        });
      if (!env.FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64 && !env.FIREBASE_AUTH_EMULATOR_HOST)
        ctx.addIssue({
          code: 'custom',
          path: ['FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64'],
          message: 'required unless using the local Auth Emulator',
        });
    }
    if (env.NODE_ENV !== 'production') return;
    if (env.FEATURE_FIREBASE_AUTH) {
      const origin = new URL(env.WEB_APP_URL);
      if (origin.protocol !== 'https:' || !env.CORS_ORIGINS?.includes(origin.origin))
        ctx.addIssue({
          code: 'custom',
          path: ['WEB_APP_URL'],
          message: 'must be the public HTTPS Web origin listed in CORS_ORIGINS',
        });
    }
    if (env.AI_PROVIDER === 'mock')
      ctx.addIssue({
        code: 'custom',
        path: ['AI_PROVIDER'],
        message: 'mock forbidden in production',
      });
    if (env.CORS_ORIGINS === undefined)
      ctx.addIssue({ code: 'custom', path: ['CORS_ORIGINS'], message: 'required in production' });
    if (!env.VAPID_PUBLIC_KEY)
      ctx.addIssue({
        code: 'custom',
        path: ['VAPID_PUBLIC_KEY'],
        message: 'required in production',
      });
    if (!env.VAPID_PRIVATE_KEY)
      ctx.addIssue({
        code: 'custom',
        path: ['VAPID_PRIVATE_KEY'],
        message: 'required in production',
      });
    if (!env.VAPID_SUBJECT)
      ctx.addIssue({
        code: 'custom',
        path: ['VAPID_SUBJECT'],
        message: 'required in production',
      });
    if (!env.FILE_ENCRYPTION_KEYS) {
      ctx.addIssue({
        code: 'custom',
        path: ['FILE_ENCRYPTION_KEYS'],
        message: 'required in production',
      });
    } else {
      const keys = new Map<number, Buffer>();
      for (const entry of env.FILE_ENCRYPTION_KEYS.split(',')) {
        const [version, encoded] = entry.includes(':')
          ? entry.split(':')
          : [String(env.FILE_ENCRYPTION_ACTIVE_KEY_VERSION), entry];
        if (version && encoded) keys.set(Number(version), Buffer.from(encoded, 'base64'));
      }
      const active = keys.get(env.FILE_ENCRYPTION_ACTIVE_KEY_VERSION);
      if (!active || active.length !== 32)
        ctx.addIssue({
          code: 'custom',
          path: ['FILE_ENCRYPTION_KEYS'],
          message: 'active 32-byte key required',
        });
    }
    if (env.E2E_SHORT_TIMERS)
      ctx.addIssue({
        code: 'custom',
        path: ['E2E_SHORT_TIMERS'],
        message: 'forbidden in production',
      });
    if (env.JWT_ACCESS_SECRET === 'dev-only-access-secret-0000000000000000')
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'the former development default is not allowed in production',
      });
    if (!env.SMTP_URL || !env.MAIL_FROM)
      ctx.addIssue({ code: 'custom', path: ['SMTP_URL'], message: 'required in production' });
    if (env.COOKIE_SECURE !== true)
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'must be true in production',
      });
    if (env.BCRYPT_COST !== undefined && env.BCRYPT_COST < 12)
      ctx.addIssue({ code: 'custom', path: ['BCRYPT_COST'], message: 'below 12 is test-only' });
  });

export function parseEnv(input: Record<string, string | undefined>) {
  rejectProductionAuthEmulator(input);
  const result = schema.safeParse(input);
  if (!result.success) {
    // Report names only: URL validators and user-supplied values may contain credentials.
    const fields = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Invalid API environment: ${fields.join(', ')}`);
  }
  const env = result.data;
  const test = env.NODE_ENV === 'test';
  // "ilmu" is the provider name, not a model id. Older local .env files used it
  // as a shorthand; resolve it to the reviewed vision model instead of sending
  // an invalid model and turning every screen check into AI_PROVIDER_UNAVAILABLE.
  const ilmuScreenModel =
    env.AI_PROVIDER === 'ilmu' && env.AI_MODEL_SCREEN === 'ilmu' ? undefined : env.AI_MODEL_SCREEN;
  return {
    ...env,
    AI_MODEL_SCREEN:
      env.AI_PROVIDER === 'ilmu'
        ? ilmuScreenModel || 'ilmu-vision-v1.3'
        : env.AI_PROVIDER === 'anthropic'
          ? env.AI_MODEL_SCREEN || env.ANTHROPIC_MODEL
          : env.AI_MODEL_SCREEN,
    // Deployments not using SCREEN can boot without credentials, but cannot dispatch AI calls.
    AI_PROVIDER:
      env.AI_PROVIDER ??
      (env.NODE_ENV === 'production' ? ('disabled' as const) : ('mock' as const)),
    FILE_STORAGE_DIR: resolve(workspaceRoot(), env.FILE_STORAGE_DIR),
    LOG_LEVEL: env.LOG_LEVEL ?? (env.NODE_ENV === 'development' ? 'debug' : 'info'),
    CORS_ORIGINS: env.CORS_ORIGINS ?? ['http://localhost:3000'],
    SWAGGER_ENABLED: env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production',
    // Test-only relaxation (architecture/auth.md §1); production rejects it above.
    BCRYPT_COST: env.BCRYPT_COST ?? (test ? 4 : 12),
  };
}

export type ApiEnv = ReturnType<typeof parseEnv>;

export function loadEnv(): ApiEnv {
  if (process.env.OPENAPI_GENERATE === '1') {
    rejectProductionAuthEmulator(process.env);
    // Standalone metadata generation needs neither credentials nor local services.
    return parseEnv({
      OPENAPI_GENERATE: '1',
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      WORKERS_ENABLED: 'false',
      DATABASE_URL: 'postgres://127.0.0.1:1/offline',
      REDIS_URL: 'redis://127.0.0.1:1/0',
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    });
  }
  // Shell settings (including isolated e2e URLs) take precedence over local dev defaults.
  const path = join(workspaceRoot(), '.env');
  if (process.env.NODE_ENV !== 'production' && existsSync(path)) process.loadEnvFile(path);
  return parseEnv(process.env);
}
