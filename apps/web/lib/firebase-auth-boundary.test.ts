import { afterEach, expect, it, vi } from 'vitest';
import { contentSecurityPolicy } from './content-security-policy';
import {
  emailActionLocale,
  firebaseAccountLinkingEnabled,
  firebaseAuthEmulatorUrl,
  firebaseBrowserEnabled,
  firebaseLoginTarget,
  isFirebaseAuthRoute,
  legacyLoginTarget,
  rebaseAuthNext,
} from './firebase-auth-boundary';

afterEach(() => vi.unstubAllEnvs());
const locales = ['en', 'ms', 'zh-CN'];
it('limits the exception to the exact localized auth routes', () => {
  for (const locale of locales)
    for (const route of ['login', 'register', 'forgot-password', 'verify-email', 'auth/action'])
      expect(isFirebaseAuthRoute(`/${locale}/${route}`, locales)).toBe(true);
  for (const path of [
    '/',
    '/en',
    '/en/verify-email/pending',
    '/en/auth/action/extra',
    '/xx/auth/action',
    '/auth/action',
    '/en/reset-password',
    '/en/dashboard',
    '/en/focus',
    '/en/focus/session/id',
    '/xx/login',
  ])
    expect(isFirebaseAuthRoute(path, locales)).toBe(false);
});
it('chooses a supported action locale without accepting external continuation URLs', () => {
  const origin = 'https://app.example';
  expect(emailActionLocale('ms', 'https://foreign.example/en/auth/action', origin)).toBe('ms');
  expect(emailActionLocale(undefined, origin + '/zh-CN/auth/action', origin)).toBe('zh-CN');
  expect(emailActionLocale(undefined, origin + '/ms/auth/action?flow=verifyEmail', origin)).toBe(
    'ms',
  );
  expect(
    emailActionLocale(undefined, origin + '/ms/auth/action?flow=verifyEmail&next=/focus', origin),
  ).toBeUndefined();
  expect(
    emailActionLocale(undefined, 'https://foreign.example/en/auth/action', origin),
  ).toBeUndefined();
  expect(
    emailActionLocale('xx', origin + '/ms/auth/action?oobCode=fixture', origin),
  ).toBeUndefined();
});
it('accepts the localized continuation and rejects ambiguous redirect destinations', () => {
  expect(firebaseLoginTarget('/en/focus?from=login', 'en')).toBe('/focus?from=login');
  for (const unsafe of [
    '//elsewhere.test',
    '/\\elsewhere.test',
    '/ms/focus',
    '/en/%2F%2Felsewhere.test',
    '/en//elsewhere.test',
    '/en/../admin',
  ])
    expect(firebaseLoginTarget(unsafe, 'en')).toBeUndefined();
});
it('rebases a safe continuation and rejects ambiguous or external targets', () => {
  const target = rebaseAuthNext('/en/focus?tab=week#timer', 'ms');
  expect(target).toBe('/ms/focus?tab=week#timer');
  expect(firebaseLoginTarget(target ?? null, 'ms')).toBe('/focus?tab=week#timer');
  expect(legacyLoginTarget(target ?? null)).toBe('/focus?tab=week#timer');
  expect(rebaseAuthNext('/dashboard?tab=week', 'ms')).toBe('/dashboard?tab=week');
  for (const next of [
    'https://other.test/focus',
    '//other.test/focus',
    '/\\other.test/focus',
    '/en//other.test/focus',
    '/en/%2f%2fother.test',
    '/en/../focus',
    '/en/./focus',
  ]) {
    expect(rebaseAuthNext(next, 'ms')).toBeUndefined();
    expect(legacyLoginTarget(next)).toBeUndefined();
  }
});

it('preserves the normal CSP and enables limited auth CSP only with full config', () => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'false');
  expect(firebaseBrowserEnabled()).toBe(false);
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'true');
  expect(firebaseBrowserEnabled()).toBe(false);
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'fixture');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'fixture-project');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'fixture');
  const normal = contentSecurityPolicy('fixture', undefined, false);
  expect(normal).not.toMatch(/googleapis|firebase|github/);
  expect(contentSecurityPolicy('fixture', undefined, false, firebaseBrowserEnabled())).toContain(
    'https://securetoken.googleapis.com',
  );
});

it('allows only the loopback origin in development auth CSP', () => {
  vi.stubEnv('NODE_ENV', 'development');
  const url = 'http://localhost:9099';
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL', url);
  const auth = contentSecurityPolicy('fixture', undefined, true, true, firebaseAuthEmulatorUrl());
  expect(auth).toContain(`connect-src 'self' ${url};`);
  expect(auth).toContain(`frame-src 'self' ${url};`);
  expect(auth).not.toMatch(/googleapis|accounts\.google\.com/);
  const bootstrap = 'https://apis.google.com/js/api.js';
  expect(auth).toContain(bootstrap);
  expect(auth).toContain('https://apis.google.com/_/scs/abc-static/_/js/');
  expect(auth).not.toContain("'strict-dynamic'");
  const nonAuth = contentSecurityPolicy('fixture', undefined, true, false, url);
  const production = contentSecurityPolicy('fixture', undefined, false, true, url);
  for (const policy of [nonAuth, production]) {
    expect(policy).not.toContain(url);
    expect(policy).not.toContain(bootstrap);
    expect(policy).toContain("'strict-dynamic'");
  }
});

it('keeps demo auth disabled when the development emulator is not valid', () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'demo-fokuslah');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'fixture');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'fixture');
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'true');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL', 'http://remote.example:9099');
  expect(firebaseBrowserEnabled()).toBe(false);
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL', 'http://127.0.0.1:9099');
  expect(firebaseBrowserEnabled()).toBe(true);
  vi.stubEnv('NODE_ENV', 'production');
  expect(firebaseBrowserEnabled()).toBe(false);
});


it('keeps linking off unless both Web flags and auth configuration are present', () => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_ACCOUNT_LINKING', 'true');
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'false');
  expect(firebaseAccountLinkingEnabled()).toBe(false);
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'true');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', '');
  expect(firebaseAccountLinkingEnabled()).toBe(false);
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'fixture');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'fixture-project');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'fixture');
  expect(firebaseAccountLinkingEnabled()).toBe(true);
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_ACCOUNT_LINKING', 'false');
  expect(firebaseBrowserEnabled()).toBe(true);
  expect(firebaseAccountLinkingEnabled()).toBe(false);
});
