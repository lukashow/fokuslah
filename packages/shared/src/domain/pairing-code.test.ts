import { describe, expect, it } from 'vitest';
import {
  buildLockdownDeepLink,
  CROCKFORD_BASE32_ALPHABET,
  encodePairingCode,
  normalizePairingCode,
} from './pairing-code';
import { PAIRING_CODE_LENGTH } from '../constants/limits';

describe('BR-PAIR-01 pairing code alphabet and normalization', () => {
  it('uses the 32-character Crockford Base32 alphabet without I, L, O, U', () => {
    expect(CROCKFORD_BASE32_ALPHABET).toHaveLength(32);
    for (const ch of ['I', 'L', 'O', 'U']) {
      expect(CROCKFORD_BASE32_ALPHABET).not.toContain(ch);
    }
  });

  it('encodes 8 random bytes into an 8-character Crockford Base32 code', () => {
    const bytes = new Uint8Array([0, 1, 9, 10, 17, 18, 30, 31]);
    const code = encodePairingCode(bytes);
    expect(code).toHaveLength(PAIRING_CODE_LENGTH);
    expect(code).toBe('019AHJYZ');
  });

  it('rejects insufficient byte buffers', () => {
    expect(() => encodePairingCode(new Uint8Array(7))).toThrow();
  });

  it('normalizes lowercase, spaces, hyphens and O/I/L confusables, and rejects U or bad length', () => {
    expect(normalizePairingCode(' abcd-1234 ')).toBe('ABCD1234');
    expect(normalizePairingCode('oIl0-1234')).toBe('01101234');
    expect(normalizePairingCode('ABCD123U')).toBeNull();
    expect(normalizePairingCode('ABCD123')).toBeNull();
    expect(normalizePairingCode('ABCD12345')).toBeNull();
    expect(normalizePairingCode('')).toBeNull();
  });

  it('builds the fokuslah://lockdown deep link', () => {
    expect(buildLockdownDeepLink('ABCD1234')).toBe('fokuslah://lockdown?code=ABCD1234');
  });
});
