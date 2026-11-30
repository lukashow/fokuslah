import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Playwright owns apps/web/tests (e2e). Unit tests are *.test.ts(x).
    include: ['**/*.test.{ts,tsx}'],
    exclude: ['node_modules/**', '.next/**', 'tests/**'],
    passWithNoTests: true,
  },
});
