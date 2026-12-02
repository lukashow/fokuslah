import type { CompanionOfferClosedEvent, CompanionStatusEvent } from '@fokuslah/schemas';

/** Host-side view of "Use phone camera" (device-pairing flow 1, FR-DEV-09). */
export type CompanionOfferState =
  | { kind: 'idle' }
  | { kind: 'waiting'; offerId: string; expiresAt: number }
  | { kind: 'accepted'; offerId: string }
  | { kind: 'connected'; companionId: string }
  | { kind: 'disconnected'; companionId: string }
  | { kind: 'expired' };

export type CompanionOfferAction =
  | { type: 'offered'; offerId: string; expiresAt: string }
  | { type: 'closed'; event: CompanionOfferClosedEvent }
  | { type: 'status'; event: CompanionStatusEvent }
  | { type: 'tick'; now: number }
  | { type: 'reset' };

export function companionOfferReducer(
  state: CompanionOfferState,
  action: CompanionOfferAction,
): CompanionOfferState {
  switch (action.type) {
    case 'offered':
      return { kind: 'waiting', offerId: action.offerId, expiresAt: Date.parse(action.expiresAt) };
    case 'closed': {
      if (state.kind !== 'waiting' || state.offerId !== action.event.offerId) return state;
      if (action.event.reason === 'ACCEPTED') return { kind: 'accepted', offerId: state.offerId };
      if (action.event.reason === 'EXPIRED') return { kind: 'expired' };
      // CANCELLED or SUPERSEDED: this host (or another tab) withdrew the offer.
      return { kind: 'idle' };
    }
    case 'status':
      // Statuses only matter once our offer was accepted or a companion is known.
      if (
        state.kind !== 'accepted' &&
        state.kind !== 'connected' &&
        state.kind !== 'disconnected'
      ) {
        return state;
      }
      return action.event.connected
        ? { kind: 'connected', companionId: action.event.companionId }
        : { kind: 'disconnected', companionId: action.event.companionId };
    case 'tick':
      return state.kind === 'waiting' && action.now >= state.expiresAt
        ? { kind: 'expired' }
        : state;
    case 'reset':
      return { kind: 'idle' };
  }
}

/** Whole seconds left on a waiting offer (never negative). */
export function secondsLeft(state: CompanionOfferState, now: number): number {
  return state.kind === 'waiting' ? Math.max(0, Math.ceil((state.expiresAt - now) / 1000)) : 0;
}
