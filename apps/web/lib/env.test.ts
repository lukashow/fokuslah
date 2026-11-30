// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAuthStore } from '../stores/auth';
import { getInternalApiOrigin, getPublicWebEnv } from './env';

afterEach(() => vi.unstubAllEnvs());

describe('web environment', () => {
  it('defaults production realtime to same-origin and keeps the internal origin out of public config', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', undefined);
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://focus.example/');
    vi.stubEnv('API_INTERNAL_URL', 'http://internal:4000/');
    expect(getPublicWebEnv()).toEqual({
      appOrigin: 'https://focus.example',
      realtimeOrigin: undefined,
    });
    expect(getInternalApiOrigin()).toBe('http://internal:4000');
  });

  it('defaults development sockets to the local API and allows a configured first-party origin', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', undefined);
    expect(getPublicWebEnv().realtimeOrigin).toBe('http://localhost:4000');
    vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', 'https://realtime.example');
    expect(getPublicWebEnv().realtimeOrigin).toBe('https://realtime.example');
  });

  it.each([
    '//bad.example',
    'data:text/plain,abc',
    'https://user:password@example.org',
    'https://*.example.org',
    'https://example.org/extra',
    'https://example.org?key=secret',
  ])('rejects unsafe config without echoing it (%#)', (value) => {
    vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', value);
    expect(() => getPublicWebEnv()).toThrow(
      /^Expected an HTTP\(S\) origin for NEXT_PUBLIC_REALTIME_URL$/,
    );
  });

  it('never returns a shared auth store during server rendering', () => {
    const first = getAuthStore();
    first.getState().setSession({
      userId: 'first',
      accessToken: 'temporary',
      accessTokenExpiresAt: '2026-01-01T00:00:00Z',
    });
    expect(getAuthStore().getState().session).toBeNull();
  });
});

it('can load the SDK binding during SSR but cannot send browser API requests from the server', async () => {
  const network = vi.spyOn(globalThis, 'fetch');
  try {
    const { api } = await import('./api-client');
    await expect(api.GET('/health')).rejects.toThrow();
    expect(network).not.toHaveBeenCalled();
  } finally {
    network.mockRestore();
  }
});
