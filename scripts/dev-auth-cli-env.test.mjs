import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firebaseCliEnv } from './dev-auth-cli-env.mjs';

test('emulator CLI receives only the non-secret host allowlist, including Windows casing', () => {
  const host = { Path: 'fixture-path', SystemRoot: 'fixture-root', HTTPS_PROXY: 'fixture-proxy' };
  assert.deepEqual(
    firebaseCliEnv(
      {
        ...host,
        FIREBASE_TOKEN: 'fixture',
        GOOGLE_APPLICATION_CREDENTIALS: 'fixture',
        DATABASE_URL: 'fixture',
        NEXT_PUBLIC_FIREBASE_API_KEY: 'fixture',
        JWT_ACCESS_SECRET: 'fixture',
        npm_config_userconfig: 'fixture',
      },
      true,
    ),
    host,
  );
  assert.deepEqual(firebaseCliEnv({ PATH: 'path', Path: 'not-posix', HOME: '/tmp' }, false), {
    PATH: 'path',
    HOME: '/tmp',
  });
});
