import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createDb } from '@fokuslah/db';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import Redis from 'ioredis';
import type { TestProject } from 'vitest/node';
import { testTargets } from './fixtures/targets';

declare module 'vitest' {
  interface ProvidedContext {
    e2eStorageDir: string;
  }
}

export default async function setup(project: TestProject) {
  const targets = testTargets(process.env);
  const connection = createDb(targets.database);
  try {
    await migrate(connection.db, {
      migrationsFolder: resolve(__dirname, '../../../packages/db/src/migrations'),
    });
  } finally {
    await connection.close();
  }

  const redis = new Redis(targets.redis, {
    lazyConnect: true,
    retryStrategy: () => null,
    maxRetriesPerRequest: 0,
  });
  try {
    await redis.connect();
    const info = await redis.client('INFO');
    if (typeof info !== 'string' || !info.split(/\s+/).includes('db=15')) {
      throw new Error('The Redis connection must actually select test database 15');
    }
    await redis.flushdb(); // dedicated REDIS_URL_TEST database 15, never the application DB
  } finally {
    redis.disconnect();
  }

  const storage = await mkdtemp(join(tmpdir(), 'fokuslah-api-e2e-'));
  project.provide('e2eStorageDir', storage);
  return () => rm(storage, { recursive: true, force: true });
}
