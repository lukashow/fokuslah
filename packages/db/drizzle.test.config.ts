import { defineConfig } from 'drizzle-kit';

import { loadWorkspaceDotEnv } from './env';

loadWorkspaceDotEnv();

const url = process.env.DATABASE_URL_TEST;
if (!url || url === process.env.DATABASE_URL || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('DATABASE_URL_TEST must name a separate *_test database');
}
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './src/migrations',
  casing: 'snake_case',
  dbCredentials: { url },
});
