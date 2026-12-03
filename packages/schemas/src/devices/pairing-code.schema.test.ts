import { describe, expect, it } from 'vitest';
import {
  ClaimPairingCodeSchema,
  CreatePairingCodeSchema,
  PairingClaimedEventSchema,
  PairingCodeResultSchema,
} from './pairing-code.schema';

const id = '5145ac7d-bcc9-4d85-bfd5-f83fe1d08a86';

describe('M8-03 pairing code schemas', () => {
  it('accepts only ANDROID_LOCKDOWN with a focusSessionId', () => {
    expect(
      CreatePairingCodeSchema.safeParse({ purpose: 'ANDROID_LOCKDOWN', focusSessionId: id })
        .success,
    ).toBe(true);
    expect(
      CreatePairingCodeSchema.safeParse({ purpose: 'CAMERA_COMPANION', focusSessionId: id })
        .success,
    ).toBe(false);
    expect(
      CreatePairingCodeSchema.safeParse({ purpose: 'ANDROID_PAIRING', focusSessionId: id }).success,
    ).toBe(false);
    expect(CreatePairingCodeSchema.safeParse({ purpose: 'ANDROID_LOCKDOWN' }).success).toBe(false);
  });

  it('validates claim input and result/event shapes', () => {
    expect(ClaimPairingCodeSchema.parse({ code: '  abcd-1234  ' })).toEqual({ code: 'abcd-1234' });
    expect(ClaimPairingCodeSchema.safeParse({ code: '   ' }).success).toBe(false);
    expect(
      PairingCodeResultSchema.parse({
        code: 'ABCD1234',
        url: 'fokuslah://lockdown?code=ABCD1234',
        expiresAt: new Date('2026-12-01T00:02:00Z'),
      }).expiresAt,
    ).toBe('2026-12-01T00:02:00.000Z');
    expect(
      PairingClaimedEventSchema.safeParse({
        purpose: 'ANDROID_LOCKDOWN',
        deviceId: id,
        focusSessionId: id,
      }).success,
    ).toBe(true);
  });
});
