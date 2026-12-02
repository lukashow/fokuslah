import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { defineConfig } from 'drizzle-kit';

// `pnpm --filter @fokuslah/db db:migrate` runs drizzle-kit with cwd
// packages/db, so the workspace-root .env never enters the child environment.
// Mirror apps/api loadEnv: shell settings take precedence over the local .env
// (process.loadEnvFile never overwrites an existing variable).
function loadDotEnv(): void {
  let dir = __dirname;
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) {
      const path = join(dir, '.env');
      if (process.env.NODE_ENV !== 'production' && existsSync(path)) process.loadEnvFile(path);
      return;
    }
    const parent = dirname(dir);
    if (parent === dir) return; // standalone deployment; secrets come from the real environment
    dir = parent;
  }
}

loadDotEnv();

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
