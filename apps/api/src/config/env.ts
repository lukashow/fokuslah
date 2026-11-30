import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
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
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, hostname: /.+/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/, hostname: /.+/ }),
    FILE_STORAGE_DIR: z.string().trim().min(1).default('./fokuslah-data'),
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
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    if (env.CORS_ORIGINS === undefined)
      ctx.addIssue({ code: 'custom', path: ['CORS_ORIGINS'], message: 'required in production' });
    if (env.E2E_SHORT_TIMERS)
      ctx.addIssue({
        code: 'custom',
        path: ['E2E_SHORT_TIMERS'],
        message: 'forbidden in production',
      });
  });

export function parseEnv(input: Record<string, string | undefined>) {
  const result = schema.safeParse(input);
  if (!result.success) {
    // Report names only: URL validators and user-supplied values may contain credentials.
    const fields = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Invalid API environment: ${fields.join(', ')}`);
  }
  const env = result.data;
  return {
    ...env,
    FILE_STORAGE_DIR: resolve(workspaceRoot(), env.FILE_STORAGE_DIR),
    LOG_LEVEL: env.LOG_LEVEL ?? (env.NODE_ENV === 'development' ? 'debug' : 'info'),
    CORS_ORIGINS: env.CORS_ORIGINS ?? ['http://localhost:3000'],
    SWAGGER_ENABLED: env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production',
  };
}

export type ApiEnv = ReturnType<typeof parseEnv>;

export function loadEnv(): ApiEnv {
  if (process.env.OPENAPI_GENERATE === '1') {
    // Standalone metadata generation needs neither credentials nor local services.
    return parseEnv({
      OPENAPI_GENERATE: '1',
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      WORKERS_ENABLED: 'false',
      DATABASE_URL: 'postgres://127.0.0.1:1/offline',
      REDIS_URL: 'redis://127.0.0.1:1/0',
    });
  }
  // Shell settings (including isolated e2e URLs) take precedence over local dev defaults.
  const path = join(workspaceRoot(), '.env');
  if (process.env.NODE_ENV !== 'production' && existsSync(path)) process.loadEnvFile(path);
  return parseEnv(process.env);
}
