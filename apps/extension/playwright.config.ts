import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/build-package.ts',
  testMatch: '**/*.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 90_000,
  // Traces and screenshots may capture credentials in the login form.
  use: { trace: 'off', screenshot: 'off', video: 'off' },
});
