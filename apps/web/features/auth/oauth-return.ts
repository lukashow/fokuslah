import type { SocialProvider } from './social-signup-intent';

const KEY = 'fokuslah-oauth-return';
const MAX_AGE = 5 * 60_000;

export function clearOAuthReturn() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* unavailable storage */
  }
}

export function rememberOAuthReturn(provider: SocialProvider) {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ provider, startedAt: Date.now(), path: location.pathname }),
    );
  } catch {
    /* the redirect still works */
  }
}

export function hasOAuthReturn(): boolean {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (
      typeof value === 'object' &&
      value !== null &&
      'provider' in value &&
      (value.provider === 'google' || value.provider === 'github') &&
      'path' in value &&
      value.path === location.pathname &&
      'startedAt' in value &&
      typeof value.startedAt === 'number'
    ) {
      const age = Date.now() - value.startedAt;
      return age >= 0 && age < MAX_AGE;
    }
  } catch {
    /* no marker */
  }
  return false;
}
