import { useCallback, useEffect, useReducer, useState } from 'react';
import { isApiError } from '@fokuslah/sdk';
import type { CompanionOfferClosedEvent, CompanionStatusEvent } from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { useRealtimeSocket } from '@/providers/realtime-provider';
import { companionOfferReducer, secondsLeft } from './companion-offer-state';

/**
 * "Use phone camera" on the web host (device-pairing flow 1): makes a Companion Offer,
 * follows `companion:offer-closed` / `companion:status`, and counts down to expiry.
 */
export function useCompanionOffer(focusSessionId?: string) {
  const { socket } = useRealtimeSocket();
  const [state, dispatch] = useReducer(companionOfferReducer, { kind: 'idle' });
  const [now, setNow] = useState(() => Date.now());
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!socket) return;
    const onClosed = (event: CompanionOfferClosedEvent) => dispatch({ type: 'closed', event });
    const onStatus = (event: CompanionStatusEvent) => dispatch({ type: 'status', event });
    socket.on('companion:offer-closed', onClosed);
    socket.on('companion:status', onStatus);
    return () => {
      socket.off('companion:offer-closed', onClosed);
      socket.off('companion:status', onStatus);
    };
  }, [socket]);

  const waiting = state.kind === 'waiting';
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      dispatch({ type: 'tick', now: current });
    }, 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  const offer = useCallback(async () => {
    setBusy(true);
    setErrorCode(null);
    try {
      const { data, error } = await api.POST('/companion-offers', {
        body: focusSessionId ? { focusSessionId } : {},
      });
      if (error || !data) {
        setErrorCode(isApiError(error) ? error.error.code : 'GENERIC');
        return;
      }
      setNow(Date.now());
      dispatch({ type: 'offered', offerId: data.id, expiresAt: String(data.expiresAt) });
    } finally {
      setBusy(false);
    }
  }, [focusSessionId]);

  const cancel = useCallback(async () => {
    if (state.kind === 'waiting') {
      await api.DELETE('/companion-offers/{id}', { params: { path: { id: state.offerId } } });
    }
    dispatch({ type: 'reset' });
  }, [state]);

  return { state, offer, cancel, busy, errorCode, secondsLeft: secondsLeft(state, now) };
}
