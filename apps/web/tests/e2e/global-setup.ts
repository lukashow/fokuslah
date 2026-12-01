import Redis from 'ioredis';

/**
 * Runs before Playwright starts the API. The web suite shares the disposable
 * `redis-test` Docker instance (DB 15); flush it so rate-limit and socket state
 * never leak between runs. Never point this at the application Redis.
 */
export default async function globalSetup(): Promise<void> {
  const target = process.env.REDIS_URL_TEST ?? process.env.PLAYWRIGHT_REDIS_URL;
  if (!target) {
    throw new Error(
      'REDIS_URL_TEST is required (docker compose up -d redis-test; see .env.example).',
    );
  }
  const url = new URL(target);
  const loopback = ['127.0.0.1', '[::1]', 'localhost'];
  if (url.protocol !== 'redis:' || !loopback.includes(url.hostname) || url.pathname !== '/15') {
    throw new Error('REDIS_URL_TEST must be a loopback redis:// URL selecting database 15.');
  }

  const redis = new Redis(target, {
    lazyConnect: true,
    connectTimeout: 3000,
    maxRetriesPerRequest: 1,
  });
  try {
    await redis.connect();
    await redis.flushdb();
  } catch (error) {
    throw new Error(`Could not reach the test Redis at ${url.host}: ${String(error)}`);
  } finally {
    redis.disconnect();
  }
}
