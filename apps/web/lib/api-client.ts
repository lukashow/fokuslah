import { createApiClient } from '@fokuslah/sdk';
import { getAuthStore } from '../stores/auth';

/**
 * Web session plumbing: the access token lives in memory only; the refresh
 * token never leaves the httpOnly `fk_rt` cookie. A 401 UNAUTHENTICATED
 * triggers one silent `POST /auth/refresh` via the SDK middleware.
 */
export const api = createApiClient({
  baseUrl: '/api/v1',
  headers: { 'X-Client-Type': 'WEB' },
  getAccessToken: () => getAuthStore().getState().session?.accessToken ?? null,
  refresh: async () => {
    const { data, error } = await api.auth.refresh.post(undefined);
    if (error) return null;
    getAuthStore().getState().setSession({
      accessToken: data.accessToken,
      accessTokenExpiresAt: data.accessTokenExpiresAt,
      userId: data.user.id,
    });
    return data.accessToken;
  },
  onAuthFailure: () => getAuthStore().getState().clearSession(),
});
