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
const api = 'http://127.0.0.1:4317';
export default defineConfig({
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
        NODE_ENV: 'production',
        PORT: '4317',
        LOG_LEVEL: 'silent',
        WORKERS_ENABLED: 'false',
        SWAGGER_ENABLED: 'false',
        OPENAPI_GENERATE: '0',
        CORS_ORIGINS: web,
        // M0 public landing uses neither service. Isolate future e2e journeys explicitly.
        DATABASE_URL: 'postgresql://127.0.0.1:1/fokuslah_test',
        REDIS_URL: 'redis://127.0.0.1:1/15',
      },
    },
    {
      command: 'pnpm exec next start --hostname 127.0.0.1 --port ' + target.port,
      url: web + '/en',
      reuseExistingServer: false,
      timeout: 60_000,
      env: { NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' },
    },
  ],
});
