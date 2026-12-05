import { TERMS_VERSION } from '@fokuslah/shared';

export type SocialProvider = 'google' | 'github';
const KEY = 'fokuslah-social-signup-intent';
const MAX_AGE_MS = 5 * 60_000;

export function rememberSocialSignup(provider: SocialProvider, accepted: boolean): void {
  try {
    sessionStorage.removeItem(KEY);
    if (accepted) {
      sessionStorage.setItem(
        KEY,
        JSON.stringify({
          provider,
          termsVersion: TERMS_VERSION,
          expiresAt: Date.now() + MAX_AGE_MS,
        }),
      );
    }
  } catch {
    // Unavailable storage falls back to the explicit confirmation form.
  }
}

export function takeSocialSignup(provider?: SocialProvider): boolean {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw || !provider) return false;
    const entry = JSON.parse(raw) as Record<string, unknown>;
    const now = Date.now();
    return (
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

export function suggestedDisplayName(name: string | null, email: string | null): string {
  const displayName = name?.replace(/\p{C}/gu, '').trim().slice(0, 50) ?? '';
  if (displayName.length >= 2) return displayName;
  const prefix = (email?.split('@')[0] ?? '')
    .replace(/[^\p{L}\p{N}_-]+/gu, ' ')
    .trim()
    .slice(0, 50);
  return prefix.length >= 2 ? prefix : '';
}
