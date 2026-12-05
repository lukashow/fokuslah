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

export function firebaseBrowserEnabled(): boolean {
  return (
    process.env.NEXT_PUBLIC_FEATURE_FIREBASE_AUTH === 'true' &&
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
