// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { getAuthStore } from '../stores/auth';

afterEach(() => {
  getAuthStore().getState().clearSession();
  vi.unstubAllGlobals();
});

it('calls the generated health operation on this origin with the current in-memory credential', async () => {
  const send = vi.fn(async (_request: Request) => Response.json({ status: 'ok' }));
  vi.stubGlobal('fetch', send);
  getAuthStore().getState().setSession({
    userId: 'one',
    accessToken: 'in-memory',
    accessTokenExpiresAt: '2026-01-01T00:00:00Z',
  });
  const { api } = await import('./api-client');
  expect((await api.GET('/health')).data).toEqual({ status: 'ok' });
  const request = send.mock.calls[0]?.[0];
  expect(request?.url).toBe(window.location.origin + '/api/v1/health');
  expect(request?.headers.get('X-Client-Type')).toBe('WEB');
  expect(request?.headers.get('Authorization')).toBe('Bearer in-memory');
});
