import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { testTargets } from '../../../api/tests/fixtures/targets';

export const apiUrl = 'http://127.0.0.1:4373/api/v1';
/** Real Nest + dedicated PG/Redis; no production flags, no auth bypass or DB flush. */
export async function withTestApi(
  extension: string,
  browserFeatureEnabled: boolean,
  run: () => Promise<void>,
) {
  if (existsSync('../../.env')) process.loadEnvFile('../../.env');
  if (!existsSync('../api/dist/app.module.js'))
    throw new Error('Build @fokuslah/api before running the Chromium acceptance tests');
  const { database, redis } = testTargets(process.env);
  if ((await fetch(apiUrl + '/health').catch(() => null)) !== null)
    throw new Error('Test port already occupied');
  const child = spawn(process.execPath, [resolve('tests/e2e/loopback-api.mjs')], {
    cwd: resolve('../api'),
    windowsHide: true,
    stdio: 'ignore',
    env: {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: database,
      REDIS_URL: redis,
      PORT: '4373',
      WORKERS_ENABLED: 'false',
      LOG_LEVEL: 'silent',
      AI_PROVIDER: 'mock',
      OPENAPI_GENERATE: '0',
      FEATURE_BROWSER_ENFORCEMENT: String(browserFeatureEnabled),
      FEATURE_ENFORCEMENT: 'false',
      BCRYPT_COST: '4',
      CORS_ORIGINS: extension + ',http://127.0.0.1:3373',
      WEB_APP_URL: 'http://127.0.0.1:3373',
      SMTP_URL: 'smtp://127.0.0.1:1025',
      MAIL_FROM: 'no-reply@localhost',
      COOKIE_SECURE: 'false',
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    },
  });
  try {
    const deadline = Date.now() + 90_000;
    for (;;) {
      if (child.exitCode !== null || child.signalCode !== null)
        throw new Error(
          'Isolated QA API exited before readiness (status ' +
            String(child.exitCode ?? child.signalCode) +
            ')',
        );
      if (
        (await fetch(apiUrl + '/health', { signal: AbortSignal.timeout(2500) }).catch(() => null))
          ?.ok
      )
        break;
      if (Date.now() >= deadline) throw new Error('Isolated QA API was not ready within 90s');
      await delay(250);
    }
    await run();
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const closed = once(child, 'close');
      child.kill();
      await closed;
    }
  }
}
