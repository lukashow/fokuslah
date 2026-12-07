import { LOCALES, type Locale } from '@fokuslah/shared';

export const VERIFICATION_CONTINUE_QUERY = '?flow=verifyEmail';

/** CR-0025: exact localized app routes; no prefix match (including verify-email/pending). */
const authRoutes = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/verify-email',
  '/auth/action',
]);
export function isFirebaseAuthRoute(pathname: string, locales: readonly string[]): boolean {
  const [, locale, ...route] = pathname.split('/');
  return locales.includes(locale) && authRoutes.has('/' + route.join('/').replace(/\/$/, ''));
}

export function emailActionLocale(
  lang: unknown,
  continueUrl: unknown,
  allowedOrigin: string | undefined,
): Locale | undefined {
  const language = LOCALES.find((locale) => locale === lang);
  if (language || !allowedOrigin || typeof continueUrl !== 'string') return language;
  try {
    const url = new URL(continueUrl);
    if (
      url.origin !== allowedOrigin ||
      url.username ||
      url.password ||
      (url.search && url.search !== VERIFICATION_CONTINUE_QUERY) ||
      url.hash
    )
      return;
    return LOCALES.find((locale) => url.pathname === '/' + locale + '/auth/action');
  } catch {
    return;
  }
}

function safeAuthPath(next: string | null): URL | undefined {
  const rawPath = next?.split(/[?#]/, 1)[0] ?? '';
  if (
    !next?.startsWith('/') ||
    rawPath.includes('//') ||
    rawPath.includes('\\') ||
    rawPath.includes('%') ||
    rawPath.split('/').some((segment) => segment === '.' || segment === '..') ||
    [...rawPath].some((character) => character.charCodeAt(0) <= 32)
  )
    return;
  const parsed = new URL(next, 'https://first-party.example');
  if (parsed.origin === 'https://first-party.example') return parsed;
}

/** Only locale-local, same-origin paths can receive a successful broker login. */
export function firebaseLoginTarget(next: string | null, locale: string): string | undefined {
  const parsed = safeAuthPath(next);
  if (!parsed?.pathname.startsWith('/' + locale + '/')) return;
  return parsed.pathname.slice(locale.length + 1) + parsed.search + parsed.hash;
}

function knownLocalePrefix(path: string): Locale | undefined {
  return LOCALES.find((lang) => path.startsWith('/' + lang + '/'));
}

/** Legacy login hands a locale-free destination to the localized router. */
export function legacyLoginTarget(next: string | null): string | undefined {
  const parsed = safeAuthPath(next);
  if (!parsed) return;
  const previous = knownLocalePrefix(parsed.pathname);
  const path = previous ? parsed.pathname.slice(previous.length + 1) : parsed.pathname;
  return path + parsed.search + parsed.hash;
}

/** Carry the protected page across a locale switch, not its old locale prefix. */
export function rebaseAuthNext(next: string | null, locale: Locale): string | undefined {
  const parsed = safeAuthPath(next);
  if (!parsed) return;
  const previous = knownLocalePrefix(parsed.pathname);
  const path = previous
    ? '/' + locale + parsed.pathname.slice(previous.length + 1)
    : parsed.pathname;
  return path + parsed.search + parsed.hash;
}

/** Read only a literal loopback HTTP origin; Web test/release builds ignore the variable. */
export function firebaseAuthEmulatorUrl(): string | undefined {
  const value = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
  if (process.env.NODE_ENV !== 'development' || !value) return;
  const match = /^http:\/\/(?:127\.0\.0\.1|localhost):([1-9][0-9]{0,4})$/.exec(value);
  if (match?.[0] === value && Number(match[1]) <= 65535) return value;
}

export function isFirebaseAuthDemoProject(): boolean {
  return process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith('demo-') === true;
}

export function firebaseBrowserEnabled(): boolean {
  return (
    process.env.NEXT_PUBLIC_FEATURE_FIREBASE_AUTH === 'true' &&
    (!isFirebaseAuthDemoProject() || firebaseAuthEmulatorUrl() !== undefined) &&
    Boolean(
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    )
  );
}

// A hint to refetch, never proof of linkage. No account IDs or credentials cross tabs.
export const AUTH_LINKING_REFRESH_CHANNEL = 'fk-web-sign-in-methods';

export function firebaseAccountLinkingEnabled(): boolean {
  return (
    firebaseBrowserEnabled() && process.env.NEXT_PUBLIC_FEATURE_FIREBASE_ACCOUNT_LINKING === 'true'
  );
}

export function mailboxLinkingEnabled(): boolean {
  return (
    firebaseBrowserEnabled() && process.env.NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_LINKING === 'true'
  );
}

export function emailSignInEnabled(): boolean {
  return (
    firebaseBrowserEnabled() && process.env.NEXT_PUBLIC_FEATURE_FIREBASE_EMAIL_SIGN_IN === 'true'
  );
}

export function passwordSignInOptionEnabled(): boolean {
  return (
    emailSignInEnabled() &&
    process.env.NEXT_PUBLIC_FEATURE_FIREBASE_PASSWORD_SIGN_IN_OPTION === 'true'
  );
}

/** Recognize the exact dummy configuration used by the local UI preview. */
export function isAuthUiPreview(): boolean {
  return (
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === 'fokuslah-auth-ui-fixture' &&
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID === '1:123:web:abcdef' &&
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY === 'fake-api-key'
  );
}
