import { defineConfig } from 'drizzle-kit';

import { loadWorkspaceDotEnv } from './env';

loadWorkspaceDotEnv();

// Offline generation has no reason to load credentials. Migration never guesses a target.
const url = process.env.DATABASE_URL;
if (process.argv.includes('migrate') && !url) throw new Error('DATABASE_URL is required');

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './src/migrations',
  dialect: 'postgresql',
  casing: 'snake_case',
  ...(url ? { dbCredentials: { url } } : {}),
});
