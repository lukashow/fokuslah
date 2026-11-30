import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

function createDrizzle(client: ReturnType<typeof postgres>) {
  return drizzle(client, { schema, casing: 'snake_case' });
}

export type Database = ReturnType<typeof createDrizzle>;

export interface DatabaseConnection {
  db: Database;
  close: () => Promise<void>;
}

/**
 * Creates a database connection. There is deliberately no module-level client:
 * each process (API, jobs, seeds) owns and closes its connection (ADR 0003).
 */
export function createDb(url: string): DatabaseConnection {
  if (!url) {
    throw new Error('DATABASE_URL is required to create a database connection');
  }

  const client = postgres(url, { max: 10 });
  const db = createDrizzle(client);

  return {
    db,
    close: () => client.end({ timeout: 5 }),
  };
}
