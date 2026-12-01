import 'reflect-metadata';
import { inject } from 'vitest';
import { testTargets } from './fixtures/targets';

// A worker is isolated from global setup and the calling shell. Set values before loading Nest.
const targets = testTargets(process.env);
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: targets.database,
  REDIS_URL: targets.redis,
  FILE_STORAGE_DIR: inject('e2eStorageDir'),
  AI_PROVIDER: 'mock',
  WORKERS_ENABLED: 'false',
  OPENAPI_GENERATE: '0',
  CORS_ORIGINS: 'http://localhost:3000',
  JWT_ACCESS_SECRET: 'e2e-only-access-secret-0000000000000000',
  LOG_LEVEL: 'silent',
});
