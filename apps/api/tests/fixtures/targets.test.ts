import { describe, expect, it } from 'vitest';
import { mailpitOrigin, testTargets } from './targets';

const targets = {
  DATABASE_URL_TEST: 'postgresql://localhost:5432/fokuslah_test',
  REDIS_URL_TEST: 'redis://localhost:6379/15',
};

describe('e2e isolation guards', () => {
  it('accepts explicit test targets on the local stack', () => {
    expect(testTargets(targets)).toEqual({
      database: targets.DATABASE_URL_TEST,
      redis: targets.REDIS_URL_TEST,
    });
  });

  it.each([
    { NODE_ENV: 'production' },
    { DATABASE_URL_TEST: undefined },
    { REDIS_URL_TEST: undefined },
    { DATABASE_URL_TEST: 'postgresql://localhost/fokuslah_db' },
    { DATABASE_URL_TEST: 'postgresql://db.example.com/fokuslah_test' },
    { REDIS_URL_TEST: 'redis://localhost/0' },
    { REDIS_URL_TEST: 'redis://outside.example.com/15' },
    { REDIS_URL_TEST: 'redis://localhost/15?db=0' },
    { DATABASE_URL: 'postgres://127.0.0.1/fokuslah_test' },
    { REDIS_URL: 'redis://127.0.0.1/15' },
  ])('rejects non-isolated config %# before connecting', (overrides) => {
    expect(() => testTargets({ ...targets, ...overrides })).toThrow();
  });

  it('does not use an external mail service', () => {
    expect(() => mailpitOrigin('https://mail.example.com')).toThrow(/MAILPIT_URL_TEST/);
  });
});
