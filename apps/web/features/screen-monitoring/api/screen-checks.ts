'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useAuthStore } from '@/providers/auth-provider';
import { ScreenQuotaError } from '../capture';
import type { ScreenCheckHistoryItem, UserPreferences } from '@fokuslah/schemas';
import { userKeys } from '@/features/users/hooks';
export const screenPrefsKey = (owner: string) =>
  [...userKeys.preferences, 'screen', owner] as const;
export function useScreenPreferences() {
  const owner = useAuthStore((s) => s.session?.userId) ?? '';
  return useQuery({
    queryKey: screenPrefsKey(owner),
    enabled: Boolean(owner),
    queryFn: async ({ signal }): Promise<UserPreferences> => {
      const { data, error } = await api.GET('/users/me/preferences', { signal, cache: 'no-store' });
      if (error) throw error;
      return data;
    },
  });
}
export function useScreenQuota(enabled: boolean) {
  const owner = useAuthStore((s) => s.session?.userId);
  return useQuery({
    queryKey: ['screen-quota', owner],
    enabled: Boolean(owner) && enabled,
    queryFn: async ({ signal }) => {
      const { data, error } = await api.GET('/screen-monitoring/status', {
        signal,
        cache: 'no-store',
      });
      if (error) throw error;
      return data;
    },
  });
}
export function useScreenHistory(id: string) {
  const owner = useAuthStore((s) => s.session?.userId);
  return useQuery({
    queryKey: ['screen-history', owner, id],
    enabled: Boolean(owner),
    queryFn: async ({ signal }): Promise<ScreenCheckHistoryItem[]> => {
      const { data, error } = await api.GET('/focus-sessions/{id}/screen-checks', {
        params: { path: { id } },
        signal,
        cache: 'no-store',
      });
      if (error) throw error;
      return data;
    },
  });
}
/** Do not use useMutation: neither a Blob nor FormData belongs in a query/mutation cache. */
export async function uploadScreen(
  id: string,
  connectionId: string,
  image: Blob,
  capturedAt: string,
  signal: AbortSignal,
) {
  // Normalize at the wire boundary so callers can pass any Date-parseable value.
  const capturedIso = new Date(capturedAt).toISOString();
  const { data, error, response } = await api.POST('/screen-checks', {
    params: { query: { connectionId } },
    signal,
    cache: 'no-store',
    body: { sessionId: id, capturedAt: capturedIso, image },
    bodySerializer: () => {
      const form = new FormData();
      form.append('sessionId', id);
      form.append('capturedAt', capturedIso);
      form.append('image', image, 'screen.jpg');
      return form;
    },
  });
  if (error) {
    if (error.error.code === 'AI_QUOTA_EXCEEDED') throw new ScreenQuotaError();
    throw error;
  }
  return { ...data, evidenceRevision: response.headers.get('X-Screen-Evidence-Revision') };
}
