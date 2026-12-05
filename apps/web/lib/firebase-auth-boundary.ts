/** CR-0025: exact localized app routes; no prefix match (including verify-email/pending). */
const authRoutes = new Set(['/login', '/register', '/forgot-password', '/verify-email']);
export function isFirebaseAuthRoute(pathname: string, locales: readonly string[]): boolean {
  const [, locale, ...route] = pathname.split('/');
  return locales.includes(locale) && authRoutes.has('/' + route.join('/').replace(/\/$/, ''));
}

/** Only locale-local, same-origin paths can receive a successful broker login. */
export function firebaseLoginTarget(next: string | null, locale: string): string | undefined {
  const rawPath = next?.split('?')[0] ?? '';
  if (
    !next?.startsWith('/') ||
    next.startsWith('//') ||
    rawPath.includes('\\') ||
    rawPath.includes('%') ||
    [...rawPath].some((character) => character.charCodeAt(0) <= 32)
  )
    return;
  const parsed = new URL(next, 'https://first-party.example');
  if (
    parsed.origin !== 'https://first-party.example' ||
    !parsed.pathname.startsWith('/' + locale + '/')
  )
    return;
  const target = parsed.pathname.slice(locale.length + 1);
  if (target.startsWith('//')) return;
  return target + parsed.search + parsed.hash;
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

/** Recognize the exact dummy configuration used by the local UI preview. */
export function isAuthUiPreview(): boolean {
  return (
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === 'fokuslah-auth-ui-fixture' &&
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID === '1:123:web:abcdef' &&
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY === 'fake-api-key'
  );
}
