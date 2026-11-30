const LOOPBACK = ['127.0.0.1', '[::1]', 'localhost'];

function testUrl(
  value: string | undefined,
  name: string,
  protocols: string[],
  host: string,
  pathname: string,
) {
  const fail = () => new Error(`${name} must name the local test service at ${pathname}`);
  if (!value || !URL.canParse(value)) throw fail();
  const url = new URL(value);
  if (
    !protocols.includes(url.protocol) ||
    ![...LOOPBACK, host].includes(url.hostname) ||
    url.pathname !== pathname ||
    url.search ||
    url.hash
  ) {
    throw fail();
  }
  return url;
}

/** Never fall back to the application's DB or Redis. Validate both before any writes. */
export function testTargets(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV === 'production') throw new Error('The e2e harness is test-only');
  const pg = testUrl(
    env.DATABASE_URL_TEST,
    'DATABASE_URL_TEST',
    ['postgres:', 'postgresql:'],
    'postgres',
    '/fokuslah_test',
  );
  const redis = testUrl(env.REDIS_URL_TEST, 'REDIS_URL_TEST', ['redis:'], 'redis', '/15');
  // Forbid aliasing an app target even if credentials or the local hostname differ.
  for (const [app, test, port] of [
    [env.DATABASE_URL, pg, '5432'],
    [env.REDIS_URL, redis, '6379'],
  ] as const) {
    if (app && URL.canParse(app)) {
      const existing = new URL(app);
      if (existing.pathname === test.pathname && (existing.port || port) === (test.port || port)) {
        throw new Error('The e2e harness requires dedicated test services');
      }
    }
  }
  return { database: pg.href, redis: redis.href };
}

export function mailpitOrigin(value = 'http://127.0.0.1:8025') {
  return testUrl(value, 'MAILPIT_URL_TEST', ['http:'], 'mailpit', '/').origin;
}
