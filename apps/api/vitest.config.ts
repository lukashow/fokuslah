import { resolve } from 'node:path';
import api from '@fokuslah/vitest-config/api';
import { defineConfig, mergeConfig } from 'vitest/config';

export default mergeConfig(
  api,
  defineConfig({
    resolve: { alias: { '@': resolve(__dirname, 'src') } },
    test: {
      setupFiles: ['./tests/reflect.ts'],
      include: ['src/**/*.{test,spec}.ts', 'tests/**/*.test.ts'],
      coverage: {
        thresholds: { 'src/modules/**/*.service.ts': { lines: 85, branches: 75 } },
      },
    },
  }),
);
