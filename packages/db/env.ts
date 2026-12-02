import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

// `pnpm --filter @fokuslah/db …` runs drizzle-kit/tsx with cwd packages/db, so
// the workspace-root .env never enters the child environment. Mirror apps/api
// loadEnv: walk up to pnpm-workspace.yaml and load it only when NODE_ENV is
// not production. Shell settings keep precedence: process.loadEnvFile never
// overwrites an already-set variable.
export function loadWorkspaceDotEnv(from = __dirname): void {
  let dir = from;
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
