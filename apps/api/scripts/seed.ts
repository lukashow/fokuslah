import { createDb, seedDatabase } from '@fokuslah/db';
import {
  DEFAULT_PREFERENCES,
  UserPreferencesSchema,
  EmailSchema,
  PasswordSchema,
} from '@fokuslah/schemas';
import { compare, hash } from 'bcrypt';
import { z } from 'zod';

// CLI only. The API package owns the approved bcrypt dependency; the database
// package receives hash/verify callbacks and does not depend on an application.
const SeedEnv = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  ADMIN_EMAIL: EmailSchema,
  ADMIN_PASSWORD: PasswordSchema.refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
});

async function run(): Promise<void> {
  const env = SeedEnv.safeParse(process.env);
  if (!env.success) throw new Error('Invalid seed environment');
  const { db, close } = createDb(env.data.DATABASE_URL);
  try {
    await seedDatabase(
      db,
      {
        email: env.data.ADMIN_EMAIL,
        password: env.data.ADMIN_PASSWORD,
        defaults: UserPreferencesSchema.parse({
          ...DEFAULT_PREFERENCES,
          monitoringConsentAt: null,
          screenConsentAt: null,
          browserEnrichmentConsentAt: null,
        }),
      },
      {
        hash: (value) => hash(value, 12),
        verify: (value, digest) => compare(value, digest),
      },
    );
  } finally {
    await close();
  }
}

// Never print a database error, query parameters, credentials or a hash.
void run().catch(() => {
  process.stderr.write(
    'Database seed failed. Check the database, migrations and required seed environment.\n',
  );
  process.exitCode = 1;
});
