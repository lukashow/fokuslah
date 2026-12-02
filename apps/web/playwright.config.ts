import { defineConfig, devices } from '@playwright/test';

// Dedicated loopback ports: never accept a developer's existing server as proof of a build.
const target = new URL(process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3317');
if (
  target.protocol !== 'http:' ||
  target.hostname !== '127.0.0.1' ||
  !target.port ||
  Number(target.port) < 1024 ||
  target.port === '4317' ||
  target.pathname !== '/' ||
  target.search ||
  target.hash ||
  target.username ||
  target.password
)
  throw new Error('PLAYWRIGHT_BASE_URL must be a dedicated http://127.0.0.1:<port> origin.');
const web = target.origin;
const apiPort = process.env.PLAYWRIGHT_API_PORT ?? '4317';
const api = `http://127.0.0.1:${apiPort}`;
export default defineConfig({
  // Flushes the disposable test Redis (DB 15) before the API server starts.
  globalSetup: './tests/e2e/global-setup.ts',
  testDir: './tests/e2e',
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: web, locale: 'en-US', trace: 'on-first-retry' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', grep: /@smoke/, use: { ...devices['Desktop Firefox'] } },
  ],
  webServer: [
    {
      command: 'node ../api/dist/main.js',
      url: api + '/api/v1/health',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        // Test build: `E2E_SHORT_TIMERS` lowers the focus minimum to one minute
        // (focus-sessions §11) and is rejected when NODE_ENV is production.
        NODE_ENV: 'test',
        E2E_SHORT_TIMERS: '1',
        // Keep production hashing cost while NODE_ENV is test for the short-timer flag.
        BCRYPT_COST: '12',
        PORT: apiPort,
        LOG_LEVEL: 'silent',
        // Placement runs inline so the UI sees mutations immediately in tests.
        WORKERS_ENABLED: 'false',
        SWAGGER_ENABLED: 'false',
        OPENAPI_GENERATE: '0',
        CORS_ORIGINS: web,
        // M0 public landing journeys use neither service; auth e2e overrides these
        // with the real test infrastructure via PLAYWRIGHT_DATABASE_URL and
        // PLAYWRIGHT_REDIS_URL so Postgres/Redis stay isolated per run.
        DATABASE_URL:
          process.env.PLAYWRIGHT_DATABASE_URL ?? 'postgresql://127.0.0.1:1/fokuslah_test',
        REDIS_URL: process.env.PLAYWRIGHT_REDIS_URL ?? 'redis://127.0.0.1:1/15',
        SMTP_URL: process.env.PLAYWRIGHT_SMTP_URL ?? 'smtp://127.0.0.1:1',
        MAIL_FROM: process.env.PLAYWRIGHT_MAIL_FROM ?? 'no-reply@127.0.0.1',
        WEB_APP_URL: web,
        // Production rejects COOKIE_SECURE=false; 127.0.0.1 is a trustworthy
        // origin, so the browser still accepts the Secure cookie over plain HTTP.
        COOKIE_SECURE: 'true',
        JWT_ACCESS_SECRET:
          process.env.PLAYWRIGHT_JWT_ACCESS_SECRET ??
          'e2e-jwt-secret-e2e-jwt-secret-e2e-jwt-secret',
      },
    },
    {
      command: 'pnpm exec next start --hostname 127.0.0.1 --port ' + target.port,
      url: web + '/en',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'production',
        NEXT_TELEMETRY_DISABLED: '1',
        // Without the production edge (Caddy), Next itself proxies /api/* to the API.
        PLAYWRIGHT_API_REWRITE: '1',
        API_INTERNAL_URL: api,
        NEXT_PUBLIC_REALTIME_URL: api,
      },
    },
  ],
});
