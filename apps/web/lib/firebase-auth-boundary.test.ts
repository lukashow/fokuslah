import { afterEach, expect, it, vi } from 'vitest';
import { contentSecurityPolicy } from './content-security-policy';
import {
  firebaseBrowserEnabled,
  firebaseLoginTarget,
  isFirebaseAuthRoute,
} from './firebase-auth-boundary';

afterEach(() => vi.unstubAllEnvs());
const locales = ['en', 'ms', 'zh-CN'];
it('limits the exception to the four exact localized routes', () => {
  for (const locale of locales)
    for (const route of ['login', 'register', 'forgot-password', 'verify-email'])
      expect(isFirebaseAuthRoute(`/${locale}/${route}`, locales)).toBe(true);
  for (const path of [
    '/',
    '/en',
    '/en/verify-email/pending',
    '/en/reset-password',
    '/en/dashboard',
    '/en/focus',
    '/en/focus/session/id',
    '/xx/login',
  ])
    expect(isFirebaseAuthRoute(path, locales)).toBe(false);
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
