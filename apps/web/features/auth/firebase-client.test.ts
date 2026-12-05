import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const firebase = vi.hoisted(() => {
  const auth = { emulatorConfig: null as object | null, useDeviceLanguage: vi.fn() };
  return {
    auth,
    getAuth: vi.fn(() => auth),
    initializeApp: vi.fn(() => ({ name: 'fokuslah-web-auth' })),
    setPersistence: vi.fn(async () => undefined),
    connectAuthEmulator: vi.fn(() => {
      auth.emulatorConfig = {};
    }),
  };
});

vi.mock('firebase/app', () => ({
  getApps: () => [],
  initializeApp: firebase.initializeApp,
}));
vi.mock('firebase/auth', () => ({
  getAuth: firebase.getAuth,
  setPersistence: firebase.setPersistence,
  connectAuthEmulator: firebase.connectAuthEmulator,
  browserSessionPersistence: {},
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  firebase.auth.emulatorConfig = null;
  vi.stubGlobal('window', { location: { host: 'localhost:3000' } });
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'firebase-fixture');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each(['http://127.0.0.1:9099', 'http://localhost:9099'])(
  'connects to %s before persistence and never reattaches after HMR',
  async (url) => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL', url);
    const first = await import('./firebase-client');
    await Promise.all([first.openFirebase(), first.openFirebase()]);
    expect(firebase.connectAuthEmulator).toHaveBeenCalledExactlyOnceWith(firebase.auth, url, {
      disableWarnings: true,
    });
    expect(firebase.connectAuthEmulator).toHaveBeenCalledBefore(firebase.setPersistence);
    vi.resetModules();
    await (await import('./firebase-client')).openFirebase();
    expect(firebase.getAuth).toHaveBeenCalledTimes(2);
    expect(firebase.connectAuthEmulator).toHaveBeenCalledTimes(1);
  },
);

it.each([
  ['production', 'http://localhost:9099'],
  ['test', 'http://127.0.0.1:9099'],
  ['development', 'http://example.test:9099'],
  ['development', 'http://127.0.0.2:9099'],
  ['development', 'http://localhost:9099/path'],
  ['development', 'http://localhost:9099?query=1'],
  ['development', 'https://localhost:9099'],
  ['development', 'http://localhost:65536'],
  ['development', 'http://localhost:0'],
  ['development', 'http://localhost:9099' + '\n'],
  ['development', 'http://localhost'],
])('ignores an ineligible Web emulator (%s, %j)', async (mode, url) => {
  vi.stubEnv('NODE_ENV', mode);
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL', url);
  await (await import('./firebase-client')).openFirebase();
  expect(firebase.connectAuthEmulator).not.toHaveBeenCalled();
});

it('never initializes a demo Firebase app without a valid development emulator', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'demo-fokuslah');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL', 'http://example.test:9099');
  await expect((await import('./firebase-client')).openFirebase()).rejects.toThrow(
    'Demo Firebase Auth requires a local emulator',
  );
  expect(firebase.initializeApp).not.toHaveBeenCalled();
});
