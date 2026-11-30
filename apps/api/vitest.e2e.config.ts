import { resolve } from 'node:path';
import api from '@fokuslah/vitest-config/api';
import { defineConfig, mergeConfig } from 'vitest/config';

export default mergeConfig(
  api,
  defineConfig({
    resolve: { alias: { '@': resolve(__dirname, 'src') } },
    test: {
      include: ['tests/**/*.e2e.ts'],
      globalSetup: ['./tests/global-setup.ts'],
      setupFiles: ['./tests/test-env.ts'],
      fileParallelism: false,
    },
  }),
);
