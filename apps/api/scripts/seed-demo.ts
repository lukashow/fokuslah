import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createDb, DemoSeedConflictError, seedDemoAccount } from '@fokuslah/db';
import { EmailSchema, PasswordSchema } from '@fokuslah/schemas';
import { hash } from 'bcrypt';
import { z } from 'zod';

/**
 * CLI-only bcrypt adapter (same pattern as `db:seed`). All demo data logic lives
 * in `@fokuslah/db`; this script validates the operator input and owns the
 * approved password hashing dependency.
 *
 * Usage:
 *   pnpm db:seed-demo <email> <password> <display-name> [--reset] [--complete-onboarding]
 */

const DisplayNameSchema = z.string().trim().min(2).max(50);
const NowSchema = z.iso.datetime({ offset: true });

interface ParsedArgs {
  email: string;
  password: string;
  displayName: string;
  reset: boolean;
  completeOnboarding: boolean;
  now?: Date;
}

function loadWorkspaceDotEnv(): void {
  let dir = process.cwd();
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) {
      const path = join(dir, '.env');
      if (process.env.NODE_ENV !== 'production' && existsSync(path)) process.loadEnvFile(path);
      return;
    }
    const parent = dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

function parseArgs(argv: string[]): ParsedArgs {
  const flags = new Set<string>();
  const positional: string[] = [];
  let now: Date | undefined;
  for (const value of argv) {
    if (value === '--reset' || value === '--complete-onboarding') {
      flags.add(value);
      continue;
    }
    if (value.startsWith('--now=')) {
      const parsed = NowSchema.safeParse(value.slice('--now='.length));
      if (!parsed.success) throw new Error('--now must be an ISO date-time with an offset');
      now = new Date(parsed.data);
      continue;
    }
    if (value.startsWith('--')) throw new Error(`Unknown option: ${value}`);
    positional.push(value);
  }
  if (positional.length < 3) {
    throw new Error(
      'Usage: pnpm db:seed-demo <email> <password> <display-name> [--reset] [--complete-onboarding]',
    );
  }
  const [email, password, ...nameParts] = positional;
  if (!email || !password) {
    throw new Error('Email and password are required');
  }
  return {
    email,
    password,
    displayName: nameParts.join(' '),
    reset: flags.has('--reset'),
    completeOnboarding: flags.has('--complete-onboarding'),
    ...(now ? { now } : {}),
  };
}

function validateArgs(args: ParsedArgs): ParsedArgs {
  const email = EmailSchema.safeParse(args.email);
  if (!email.success) throw new Error('Email is not valid');
  const password = PasswordSchema.safeParse(args.password);
  if (!password.success || Buffer.byteLength(args.password, 'utf8') > 72) {
    throw new Error('Password must be 8–72 characters with a letter and a digit (max 72 bytes)');
  }
  const displayName = DisplayNameSchema.safeParse(args.displayName);
  if (!displayName.success) throw new Error('Display name must be 2–50 characters');
  return {
    ...args,
    email: email.data,
    password: password.data,
    displayName: displayName.data,
  };
}

async function run(): Promise<void> {
  loadWorkspaceDotEnv();
  const args = validateArgs(parseArgs(process.argv.slice(2)));
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is required. Set it in the environment or in the workspace .env before seeding.',
    );
  }
  const { db, close } = createDb(url);
  try {
    const result = await seedDemoAccount(
      db,
      {
        email: args.email,
        password: args.password,
        displayName: args.displayName,
        reset: args.reset,
        completeOnboarding: args.completeOnboarding,
        ...(args.now ? { now: args.now } : {}),
      },
      { hash: (value) => hash(value, 12) },
    );
    const total = Object.values(result.counts).reduce((sum, value) => sum + value, 0);
    process.stdout.write(
      [
        `Demo account seeded: ${args.email}`,
        `User id: ${result.userId}`,
        `History window: ${result.startDate} → ${result.endDate} (${total} rows)`,
        `Onboarding: ${args.completeOnboarding ? 'completed' : 'not completed (step CATEGORY)'}`,
        '',
        ...Object.entries(result.counts)
          .filter(([, value]) => value > 0)
          .map(([table, value]) => `  ${table}: ${value}`),
        '',
      ].join('\n'),
    );
  } finally {
    await close();
  }
}

void run().catch((error: unknown) => {
  if (error instanceof DemoSeedConflictError) {
    process.stderr.write(`${error.message}\n`);
  } else if (error instanceof Error) {
    process.stderr.write(`${error.message}\n`);
  } else {
    process.stderr.write(
      'Demo seed failed. Check the database, migrations and the DATABASE_URL environment.\n',
    );
  }
  process.exitCode = 1;
});
