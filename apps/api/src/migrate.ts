import { resolve } from 'node:path';
import { createDb } from '@fokuslah/db';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

/**
 * One-shot migration entry point for container deploys (deployment.md §3:
 * the `migrate` service runs `node dist/migrate.js` before the API starts).
 * Mirrors the proven e2e global-setup migration: same migrator, same folder.
 * Configuration comes from the real environment only; production never loads
 * a .env file (config/env.ts loadEnv contract).
 */
async function run(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required to run migrations');
  const connection = createDb(url);
  try {
    await migrate(connection.db, {
      // dist/migrate.js → repository root → packages/db.
      migrationsFolder: resolve(__dirname, '../../../packages/db/src/migrations'),
    });
  } finally {
    await connection.close();
  }
}

void run().catch((error) => {
  // Surface the migration error for diagnosis; never print credentials or query params.
  process.stderr.write(`Migration failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
