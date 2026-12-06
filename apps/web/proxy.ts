import { APP_ROUTES } from '@fokuslah/shared';
import createMiddleware from 'next-intl/middleware';
import { hasLocale } from 'next-intl';
import { NextRequest, NextResponse } from 'next/server';
import { routing } from './i18n/routing';
import { contentSecurityPolicy } from './lib/content-security-policy';
import {
  firebaseAuthEmulatorUrl,
  firebaseBrowserEnabled,
  isFirebaseAuthRoute,
} from './lib/firebase-auth-boundary';
import { getPublicWebEnv, isDevelopment } from './lib/env';

const localize = createMiddleware(routing);
const privateRoots: readonly string[] = [
  APP_ROUTES.DASHBOARD,
  APP_ROUTES.FOCUS,
  APP_ROUTES.HISTORY,
  APP_ROUTES.TASKS,
  APP_ROUTES.CALENDAR,
  APP_ROUTES.HABITS,
  APP_ROUTES.ANALYTICS,
  APP_ROUTES.NOTIFICATIONS,
  APP_ROUTES.SETTINGS,
  APP_ROUTES.ONBOARDING,
  APP_ROUTES.ADMIN,
];

export default function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64');
  const authRoute =
    firebaseBrowserEnabled() && isFirebaseAuthRoute(request.nextUrl.pathname, routing.locales);
  const policy = contentSecurityPolicy(
    nonce,
    getPublicWebEnv().realtimeOrigin,
    isDevelopment(),
    authRoute,
    authRoute ? firebaseAuthEmulatorUrl() : undefined,
  );
  // Overwrite incoming values BEFORE next-intl forwards the rewritten request to Next SSR.
  request.headers.set('Content-Security-Policy', policy);
  request.headers.set('x-nonce', nonce);

  const [, locale, ...segments] = request.nextUrl.pathname.split('/');
  const path = '/' + segments.join('/');
  let response: NextResponse;
  if (
    hasLocale(routing.locales, locale) &&
    !request.cookies.has('fk_auth') &&
    privateRoots.some((root) => path === root || path.startsWith(root + '/'))
  ) {
    // UX hint only. Even a forged cookie never grants access to an API or user data.
    const login = request.nextUrl.clone();
    login.pathname = `/${locale}${APP_ROUTES.LOGIN}`;
    login.search = '';
    login.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
    response = NextResponse.redirect(login);
  } else {
    response = localize(request);
  }
  response.headers.set('Content-Security-Policy', policy);
  if (authRoute) {
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!api(?:/|$)|socket\\.io(?:/|$)|__(?:/|$)|_next(?:/|$)|icons(?:/|$)|models(?:/|$)|media(?:/|$)|sounds(?:/|$)|downloads(?:/|$)|sw\\.js$|manifest\\.webmanifest$|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$).*)',
  ],
};
