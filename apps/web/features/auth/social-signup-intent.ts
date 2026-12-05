import { TERMS_VERSION } from '@fokuslah/shared';

export type SocialProvider = 'google' | 'github';
const KEY = 'fokuslah-social-signup-intent';
const MAX_AGE_MS = 5 * 60_000;
const ATTEMPT_PARAM = 'signupAttempt';

function setRedirectAttempt(attempt?: string): void {
  const url = new URL(window.location.href);
  if (attempt) url.searchParams.set(ATTEMPT_PARAM, attempt);
  else if (!url.searchParams.has(ATTEMPT_PARAM)) return;
  else url.searchParams.delete(ATTEMPT_PARAM);
  // The Firebase redirect includes the current URL as its return destination.
  window.history.replaceState(window.history.state, '', url);
}

export function clearRedirectAttempt(): void {
  try {
    setRedirectAttempt();
  } catch {
    // Once the storage record has been consumed, a stale URL marker grants nothing.
  }
}

export function rememberSocialSignup(provider: SocialProvider, accepted: boolean): void {
  try {
    sessionStorage.removeItem(KEY);
    clearRedirectAttempt();
    if (accepted) {
      const attempt = crypto.randomUUID();
      sessionStorage.setItem(
        KEY,
        JSON.stringify({
          provider,
          attempt,
          termsVersion: TERMS_VERSION,
          expiresAt: Date.now() + MAX_AGE_MS,
        }),
      );
      setRedirectAttempt(attempt);
    }
  } catch {
    // Missing storage or attempt metadata falls back to explicit confirmation.
  }
}

export function takeSocialSignup(provider?: SocialProvider): boolean {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw || !provider) return false;
    const entry = JSON.parse(raw) as Record<string, unknown>;
    const attempt = new URL(window.location.href).searchParams.get(ATTEMPT_PARAM);
    const now = Date.now();
    return (
      attempt !== null &&
      entry.attempt === attempt &&
      entry.provider === provider &&
      entry.termsVersion === TERMS_VERSION &&
      typeof entry.expiresAt === 'number' &&
      entry.expiresAt > now &&
      entry.expiresAt <= now + MAX_AGE_MS
    );
  } catch {
    return false;
  }
}
