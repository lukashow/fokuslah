import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://fokuslah_user:fokuslah_secret@localhost:5432/fokuslah_db';

export const client = postgres(connectionString);
export const db = drizzle(client, { schema });
export type Database = typeof db;
