import { useCallback, useEffect, useReducer, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { isApiError, type ApiError } from '@fokuslah/sdk';
import type {
  DeviceWithPresence,
  CompanionOffer,
  CompanionOfferClosedEvent,
  CompanionStatusEvent,
} from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { useAuthStore } from '@/providers/auth-provider';
import { useRealtimeSocket } from '@/providers/realtime-provider';
import { companionOfferReducer, secondsLeft } from './companion-offer-state';

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The companion offer endpoint returned no content.');
  return data;
}

function errorCodeOf(error: unknown): string | null {
  if (!error) return null;
  return isApiError(error) ? error.error.code : 'GENERIC';
}

/** `POST /companion-offers` (FR-DEV-09). */
export function useCreateCompanionOfferMutation() {
  return useMutation({
    mutationFn: async (focusSessionId?: string) => {
      const { data, error } = await api.POST('/companion-offers', {
        body: focusSessionId ? { focusSessionId } : {},
      });
      return unwrap(data, error) as unknown as CompanionOffer;
    },
  });
}

/** `DELETE /companion-offers/:id` (FR-DEV-09). */
export function useCancelCompanionOfferMutation() {
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/companion-offers/{id}', { params: { path: { id } } });
      if (error) throw error;
    },
  });
}

/**
 * "Use phone camera" on the web host (device-pairing flow 1): makes a Companion Offer,
 * follows `companion:offer-closed` / `companion:status`, and counts down to expiry.
 */
export function useCompanionOffer(focusSessionId?: string) {
  const { socket } = useRealtimeSocket();
  const [state, dispatch] = useReducer(companionOfferReducer, { kind: 'idle' });
  const [now, setNow] = useState(() => Date.now());
  const create = useCreateCompanionOfferMutation();
  const cancelOffer = useCancelCompanionOfferMutation();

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

  const { mutateAsync: createAsync, reset: resetCreate } = create;
  const offer = useCallback(async () => {
    resetCreate();
    try {
      const created = await createAsync(focusSessionId);
      setNow(Date.now());
      dispatch({ type: 'offered', offerId: created.id, expiresAt: String(created.expiresAt) });
    } catch {
      // Shown through `errorCode`.
    }
  }, [createAsync, resetCreate, focusSessionId]);

  const { mutateAsync: cancelAsync, reset: resetCancel } = cancelOffer;
  const cancel = useCallback(async () => {
    resetCancel();
    if (state.kind === 'waiting') {
      try {
        await cancelAsync(state.offerId);
      } catch {
        return; // Keep waiting: the offer is still open; the error is shown.
      }
    }
    dispatch({ type: 'reset' });
  }, [cancelAsync, resetCancel, state]);

  return {
    state,
    offer,
    cancel,
    busy: create.isPending || cancelOffer.isPending,
    errorCode: errorCodeOf(create.error) ?? errorCodeOf(cancelOffer.error),
    secondsLeft: secondsLeft(state, now),
  };
}

export interface DeviceRow {
  id: string;
  type: 'BROWSER_EXTENSION' | 'ANDROID';
  platform: 'CHROME' | 'FIREFOX' | 'ANDROID';
  name: string;
  capabilities: DeviceWithPresence['capabilities'];
  revokedAt: string | null;
  online: boolean;
}

/** `GET /devices` — registered devices with live presence, refreshed while onboarding. */
export function useDevicesQuery() {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: ['devices', 'list'],
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await api.GET('/devices', {});
      if (error) throw error;
      return (data ?? []) as unknown as DeviceRow[];
    },
  });
}
