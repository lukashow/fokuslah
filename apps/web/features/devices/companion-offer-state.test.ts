import { describe, expect, it } from 'vitest';
import {
  companionOfferReducer,
  secondsLeft,
  type CompanionOfferState,
} from './companion-offer-state';

const offerId = '0b6f2b52-3c2a-4b8e-9f6a-0f1c2d3e4f50';
const companionId = '1c7f2b52-3c2a-4b8e-9f6a-0f1c2d3e4f51';
const deviceId = '2d8f2b52-3c2a-4b8e-9f6a-0f1c2d3e4f52';
const waiting = companionOfferReducer(
  { kind: 'idle' },
  { type: 'offered', offerId, expiresAt: '2026-12-02T10:02:00.000Z' },
);

describe('companion offer state', () => {
  it('waits, then connects when the accepted companion announces itself', () => {
    expect(waiting).toMatchObject({ kind: 'waiting', offerId });
    const accepted = companionOfferReducer(waiting, {
      type: 'closed',
      event: { offerId, reason: 'ACCEPTED', deviceId },
    });
    expect(accepted.kind).toBe('accepted');
    const connected = companionOfferReducer(accepted, {
      type: 'status',
      event: { sessionId: null, companionId, connected: true },
    });
    expect(connected).toEqual({ kind: 'connected', companionId });
    expect(
      companionOfferReducer(connected, {
        type: 'status',
        event: { sessionId: null, companionId, connected: false },
      }),
    ).toEqual({ kind: 'disconnected', companionId });
  });

  it('ignores events for other offers and statuses before acceptance', () => {
    expect(
      companionOfferReducer(waiting, {
        type: 'closed',
        event: { offerId: companionId, reason: 'ACCEPTED', deviceId: null },
      }),
    ).toBe(waiting);
    expect(
      companionOfferReducer(waiting, {
        type: 'status',
        event: { sessionId: null, companionId, connected: true },
      }),
    ).toBe(waiting);
  });

  it('expires on the server event or the local countdown', () => {
    const expiresAt = Date.parse('2026-12-02T10:02:00.000Z');
    expect(secondsLeft(waiting, expiresAt - 1500)).toBe(2);
    expect(companionOfferReducer(waiting, { type: 'tick', now: expiresAt }).kind).toBe('expired');
    expect(
      companionOfferReducer(waiting, {
        type: 'closed',
        event: { offerId, reason: 'EXPIRED', deviceId: null },
      }).kind,
    ).toBe('expired');
    const superseded: CompanionOfferState = companionOfferReducer(waiting, {
      type: 'closed',
      event: { offerId, reason: 'SUPERSEDED', deviceId: null },
    });
    expect(superseded.kind).toBe('idle');
  });
});
