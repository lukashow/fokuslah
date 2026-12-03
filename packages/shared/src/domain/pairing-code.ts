import { PAIRING_CODE_LENGTH } from '../constants/limits';

/** Crockford Base32 alphabet (BR-PAIR-01): excludes I, L, O, U to avoid ambiguity. */
export const CROCKFORD_BASE32_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const VALID_CODE_RE = new RegExp(`^[${CROCKFORD_BASE32_ALPHABET}]{${PAIRING_CODE_LENGTH}}$`);

/**
 * Deterministic Crockford Base32 encoder over caller-supplied random bytes.
 * Kept runtime-agnostic so `@fokuslah/shared` stays free of `node:crypto`.
 */
export function encodePairingCode(bytes: Uint8Array): string {
  if (bytes.length < PAIRING_CODE_LENGTH) {
    throw new Error(`Expected at least ${PAIRING_CODE_LENGTH} bytes for a pairing code`);
  }
  let out = '';
  for (let i = 0; i < PAIRING_CODE_LENGTH; i++) {
    const byte = bytes[i] ?? 0;
    out += CROCKFORD_BASE32_ALPHABET[byte & 31];
  }
  return out;
}

/**
 * Normalize a user-typed or QR-scanned Crockford Base32 code:
 * trims whitespace/hyphens, uppercases, maps visually ambiguous O→0 and I/L→1.
 * Returns null if the normalized result is not a valid 8-char Crockford Base32 code.
 */
export function normalizePairingCode(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/[\s-]+/g, '')
    .toUpperCase()
    .replaceAll('O', '0')
    .replaceAll('I', '1')
    .replaceAll('L', '1');
  return VALID_CODE_RE.test(cleaned) ? cleaned : null;
}

/** Deep link opened by Android when scanning the manual lockdown QR (device-pairing.md §3). */
export function buildLockdownDeepLink(code: string): string {
  return `fokuslah://lockdown?code=${encodeURIComponent(code)}`;
}
