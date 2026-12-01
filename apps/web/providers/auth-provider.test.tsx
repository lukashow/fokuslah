// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthStore } from '../stores/auth';
import { AuthProvider } from './auth-provider';

const mocks = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../lib/api-client', () => ({ api: { POST: mocks.post } }));

function renderProvider() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>content</AuthProvider>
    </QueryClientProvider>,
  );
}

function setHint(present: boolean) {
  document.cookie = present ? 'fk_auth=1; path=/' : 'fk_auth=; max-age=0; path=/';
}

beforeEach(() => {
  vi.clearAllMocks();
  getAuthStore().setState({ session: null, restored: false });
});
afterEach(() => {
  cleanup();
  setHint(false);
});

describe('AuthProvider session restore', () => {
  it('marks the restore settled at once without an auth hint and makes no request', () => {
    setHint(false);
    renderProvider();
    expect(getAuthStore().getState().restored).toBe(true);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('settles only after the refresh has published the restored session', async () => {
    setHint(true);
    let resolve: (value: unknown) => void = () => {};
    mocks.post.mockReturnValue(new Promise((done) => (resolve = done)));
    renderProvider();
    expect(getAuthStore().getState().restored).toBe(false);
    resolve({
      data: {
        accessToken: 'token',
        accessTokenExpiresAt: '2026-01-01T00:00:00Z',
        user: { id: 'u' },
      },
    });
    await waitFor(() => expect(getAuthStore().getState().restored).toBe(true));
    expect(getAuthStore().getState().session?.accessToken).toBe('token');
  });

  it('settles signed out when the refresh fails or rejects', async () => {
    setHint(true);
    mocks.post.mockResolvedValueOnce({ error: { code: 'UNAUTHENTICATED' } });
    renderProvider();
    await waitFor(() => expect(getAuthStore().getState().restored).toBe(true));
    expect(getAuthStore().getState().session).toBeNull();

    cleanup();
    getAuthStore().setState({ restored: false });
    mocks.post.mockRejectedValueOnce(new Error('network'));
    renderProvider();
    await waitFor(() => expect(getAuthStore().getState().restored).toBe(true));
    expect(getAuthStore().getState().session).toBeNull();
  });
});
