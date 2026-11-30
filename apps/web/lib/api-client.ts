import { createApiClient } from '@fokuslah/sdk';
import { getAuthStore } from '../stores/auth';

export const api = createApiClient({
  baseUrl: '/api/v1',
  headers: { 'X-Client-Type': 'WEB' },
  getAccessToken: () => getAuthStore().getState().session?.accessToken ?? null,
  // Only health routes exist in the M0 contract. M1 wires the real refresh mutation here.
  refresh: async () => null,
  onAuthFailure: () => getAuthStore().getState().clearSession(),
});
