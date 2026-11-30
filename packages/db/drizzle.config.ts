import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './src/migrations',
  dialect: 'postgresql',
  casing: 'snake_case',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      'postgresql://fokuslah_user:fokuslah_secret@localhost:5432/fokuslah_db',
  },
});
