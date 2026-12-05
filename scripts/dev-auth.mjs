import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { firebaseCliEnv } from './dev-auth-cli-env.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const isWindows = process.platform === 'win32';
const runId = randomBytes(6).toString('hex');
const containerLabel = 'io.fokuslah.dev-auth=disposable';
const pgPort = 25432;
const redisPort = 26379;
const database = 'fokuslah_auth';
const stack = `fokuslah-dev-auth-${runId}`;
const pg = `${stack}-postgres`;
const redis = `${stack}-redis`;
const password = randomBytes(24).toString('hex');
const web = 'http://localhost:3000';
const env = {
  ...firebaseCliEnv(process.env),
  NODE_ENV: 'development',
  POSTGRES_PASSWORD: password,
  DATABASE_URL: `postgresql://postgres:${password}@127.0.0.1:${pgPort}/${database}`,
  REDIS_URL: `redis://127.0.0.1:${redisPort}/0`,
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  WEB_APP_URL: web,
  CORS_ORIGINS: web,
  PORT: '4000',
  API_INTERNAL_URL: 'http://127.0.0.1:4000',
  NEXT_PUBLIC_APP_URL: web,
  NEXT_PUBLIC_REALTIME_URL: 'http://localhost:4000',
  FILE_STORAGE_DIR: `./fokuslah-data/${stack}`,
  COOKIE_SECURE: 'false',
  OPENAPI_GENERATE: 'false',
  WORKERS_ENABLED: 'false',
  AI_PROVIDER: 'mock',
  SMTP_URL: 'smtp://127.0.0.1:1',
  FCM_SERVICE_ACCOUNT_JSON_BASE64: '',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
  FIREBASE_AUTH_PROJECT_ID: 'demo-fokuslah',
  FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64: '',
  FEATURE_FIREBASE_AUTH: 'true',
  FEATURE_FIREBASE_GITHUB_EMAIL_PROOF: 'false',
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: 'http://127.0.0.1:9099',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-fokuslah',
  NEXT_PUBLIC_FIREBASE_API_KEY: 'demo-api-key',
  NEXT_PUBLIC_FIREBASE_APP_ID: '1:000000000000:web:demo',
  NEXT_PUBLIC_FEATURE_FIREBASE_AUTH: 'true',
  NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF: 'false',
  NEXT_TELEMETRY_DISABLED: '1',
};
const dockerEnv = { ...process.env, POSTGRES_PASSWORD: password };

const shutdown = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM', ...(isWindows ? ['SIGBREAK'] : [])])
  process.on(signal, () => shutdown.abort());
const stop = new Promise((resolve) =>
  shutdown.signal.addEventListener('abort', resolve, { once: true }),
);

function launch(file, args, options = {}) {
  const child = spawn(file, args, { cwd: root, stdio: 'inherit', ...options });
  const done = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 1));
  });
  return { child, done };
}

async function run(label, file, args, options) {
  shutdown.signal.throwIfAborted();
  if ((await launch(file, args, options).done) !== 0) throw new Error(`${label} failed.`);
}

async function dockerOutput(args) {
  const { child, done } = launch('docker', args, { stdio: ['ignore', 'pipe', 'inherit'] });
  let output = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => (output += chunk));
  if ((await done) !== 0) throw new Error('Docker command failed. Is local Docker running?');
  return output;
}

async function localDocker() {
  const localEndpoint = (value) =>
    value?.startsWith('unix:///') || value?.toLowerCase().startsWith('npipe:////./pipe/');
  if (process.env.DOCKER_HOST && !localEndpoint(process.env.DOCKER_HOST))
    throw new Error('dev:auth does not use a remote DOCKER_HOST.');
  const contexts = JSON.parse(await dockerOutput(['context', 'inspect']));
  if (!localEndpoint(contexts[0]?.Endpoints?.docker?.Host))
    throw new Error('Select a local Docker context before running dev:auth.');
}

async function stopLeftovers() {
  const output = await dockerOutput([
    'ps',
    '-a',
    '--filter',
    'label=' + containerLabel,
    '--format',
    '{{.Names}}',
  ]);
  const containers = output
    .split(/\r?\n/)
    .filter((name) => /^fokuslah-dev-auth-[a-f0-9]{12}-(postgres|redis)$/.test(name));
  if (containers.length) await run('Launcher container cleanup', 'docker', ['stop', ...containers]);
  else console.log('No disposable dev:auth containers are running.');
}

function freePort(port) {
  return new Promise((resolve, reject) => {
    const server = createServer().once('error', () =>
      reject(new Error(`Close the app using port ${port} before running dev:auth.`)),
    );
    server.listen(port, '127.0.0.1', () => server.close(resolve));
  });
}

async function waitForPostgres() {
  for (let attempt = 0; attempt < 45; attempt++) {
    shutdown.signal.throwIfAborted();
    const { done } = launch(
      'docker',
      ['exec', pg, 'pg_isready', '-q', '-h', '127.0.0.1', '-U', 'postgres', '-d', database],
      { stdio: 'ignore' },
    );
    if ((await done) === 0) return;
    await delay(1000, undefined, { signal: shutdown.signal });
  }
  throw new Error('The disposable Postgres container did not become ready.');
}

async function stopApps(running) {
  if (!running || running.child.exitCode !== null || running.child.signalCode || !running.child.pid)
    return;
  if (isWindows) {
    await launch('taskkill.exe', ['/PID', String(running.child.pid), '/T', '/F'], {
      stdio: 'ignore',
    }).done;
  } else {
    try {
      process.kill(-running.child.pid, 'SIGTERM');
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  }
  await Promise.race([running.done, delay(5000, undefined, { ref: false })]);
}

const started = [];
const processes = [];
let input;
try {
  if (process.env.NODE_ENV === 'production')
    throw new Error('dev:auth is for local development only.');
  await localDocker();
  if (process.argv.includes('--stop')) {
    await stopLeftovers();
  } else {
    await start();
  }
} catch (error) {
  if (!shutdown.signal.aborted) {
    console.error(error.message);
    process.exitCode = 1;
  }
} finally {
  input?.close();
  shutdown.abort();
  try {
    await Promise.all(processes.map(stopApps));
  } finally {
    if (started.length && (await launch('docker', ['stop', '--time', '3', ...started]).done) !== 0)
      process.exitCode = 1;
  }
}

async function start() {
  for (const port of [3000, 4000, 4001, 9099, pgPort, redisPort]) await freePort(port);

  await run('Workspace build', 'pnpm exec turbo run build --filter=./packages/**', [], {
    shell: true,
  });
  await run(
    'Postgres startup',
    'docker',
    [
      'run',
      '--rm',
      '-d',
      '--name',
      pg,
      '--label',
      containerLabel,
      '-e',
      'POSTGRES_PASSWORD',
      '-e',
      `POSTGRES_DB=${database}`,
      '-p',
      `127.0.0.1:${pgPort}:5432`,
      'postgres:16-alpine',
    ],
    { env: dockerEnv },
  );
  started.push(pg);
  await run('Redis startup', 'docker', [
    'run',
    '--rm',
    '-d',
    '--name',
    redis,
    '--label',
    containerLabel,
    '-p',
    `127.0.0.1:${redisPort}:6379`,
    'redis:7-alpine',
  ]);
  started.push(redis);
  await waitForPostgres();
  await run('Local migrations', 'pnpm db:migrate', [], { shell: true, env });
  shutdown.signal.throwIfAborted();

  console.log(`\nSignup: ${web}/en/register\nEmulator UI: http://127.0.0.1:4001/auth`);
  console.log('Use fictional accounts. Press Enter to stop and discard this test stack.');
  if (process.stdin.isTTY) {
    input = createInterface({ input: process.stdin });
    input.once('line', () => shutdown.abort());
  }
  const options = { shell: true, detached: !isWindows, stdio: ['ignore', 'inherit', 'inherit'] };
  const emulator = launch(
    'npx --yes firebase-tools@15.38.1 emulators:start --only auth --project demo-fokuslah --non-interactive',
    [],
    { ...options, env: firebaseCliEnv(process.env) },
  );
  processes.push(emulator);
  await Promise.race([
    waitForAuthEmulator(),
    emulator.done.then(() => {
      throw new Error('The local Auth Emulator stopped before becoming ready.');
    }),
  ]);
  shutdown.signal.throwIfAborted();
  processes.push(
    launch('pnpm --filter @fokuslah/api dev', [], { ...options, env }),
    launch('pnpm --filter @fokuslah/web dev -H 127.0.0.1', [], { ...options, env }),
  );
  await Promise.race([stop, ...processes.map(({ done }) => done)]);
  if (!shutdown.signal.aborted) throw new Error('A local auth process stopped unexpectedly.');
}

async function waitForAuthEmulator() {
  const url = 'http://127.0.0.1:9099/emulator/v1/projects/demo-fokuslah/oobCodes';
  for (let attempt = 0; attempt < 180; attempt++) {
    shutdown.signal.throwIfAborted();
    try {
      const response = await fetch(url, {
        signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(1000)]),
      });
      await response.body?.cancel();
      if (response.ok) return;
    } catch {
      // The on-demand CLI may still be downloading or starting.
    }
    await delay(500, undefined, { signal: shutdown.signal });
  }
  throw new Error('The local Auth Emulator did not become ready.');
}
