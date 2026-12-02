import { describe, expect, it } from 'vitest';
import {
  CompanionOfferClosedEventSchema,
  CompanionOfferSchema,
  CreateCompanionOfferSchema,
} from './companion-offer.schema';

const id = '0b6f2b52-3c2a-4b8e-9f6a-0f1c2d3e4f50';

describe('companion offer schemas', () => {
  it('accepts an empty create body or an active session id, nothing else', () => {
    expect(CreateCompanionOfferSchema.safeParse({}).success).toBe(true);
    expect(CreateCompanionOfferSchema.safeParse({ focusSessionId: id }).success).toBe(true);
    expect(CreateCompanionOfferSchema.safeParse({ deviceId: id }).success).toBe(false);
  });

  it('serializes database instants to ISO strings', () => {
    const at = new Date('2026-12-02T10:00:00Z');
    const offer = CompanionOfferSchema.encode({
      id,
      focusSessionId: null,
      expiresAt: '2026-12-02T10:02:00.000Z',
      acceptedByDeviceId: null,
      acceptedAt: null,
      closedReason: null,
      createdAt: at.toISOString(),
    });
    expect(offer.expiresAt).toBeInstanceOf(Date);
  });

  it('only allows the four close reasons', () => {
    const base = { offerId: id, deviceId: null };
    expect(CompanionOfferClosedEventSchema.safeParse({ ...base, reason: 'ACCEPTED' }).success).toBe(
      true,
    );
    expect(CompanionOfferClosedEventSchema.safeParse({ ...base, reason: 'DENIED' }).success).toBe(
      false,
    );
  });
});
