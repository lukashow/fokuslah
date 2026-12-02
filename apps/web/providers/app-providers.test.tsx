// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthStore } from '../stores/auth';
import { getThemeStore } from '../stores/theme';
import { AppProviders } from './app-providers';
import { ThemeProvider } from './theme-provider';

const mocks = vi.hoisted(() => ({
  socket: { connect: vi.fn(), disconnect: vi.fn(), on: vi.fn(), off: vi.fn() },
  create: vi.fn(),
}));
vi.mock('../lib/realtime', () => ({ createRealtimeSocket: mocks.create }));

const expires = '2026-01-01T00:00:00Z';
let query: QueryClient | undefined;
function QueryProbe() {
  query = useQueryClient();
  return null;
}
beforeEach(() => {
  vi.clearAllMocks();
  getAuthStore().getState().clearSession();
  getThemeStore().getState().setTheme('SYSTEM');
  mocks.create.mockReturnValue(mocks.socket);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
});
afterEach(() => {
  cleanup();
  getAuthStore().getState().clearSession();
  vi.unstubAllGlobals();
  query = undefined;
});

describe('application providers', () => {
  it('leaves public pages anonymous and makes no auth or socket requests', () => {
    const network = vi.fn();
    vi.stubGlobal('fetch', network);
    render(
      <AppProviders>
        <QueryProbe />
      </AppProviders>,
    );
    expect(getAuthStore().getState().session).toBeNull();
    expect(network).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(query).toBeDefined();
  });

  it('reconnects on new credentials, preserves same-user data, and clears it on logout', async () => {
    render(
      <AppProviders>
        <QueryProbe />
      </AppProviders>,
    );
    const persist = vi.fn();
    vi.stubGlobal('localStorage', { setItem: persist });
    vi.stubGlobal('sessionStorage', { setItem: persist });
    const store = getAuthStore().getState();
    act(() =>
      store.setSession({ userId: 'one', accessToken: 'token-one', accessTokenExpiresAt: expires }),
    );
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith('token-one'));
    query?.setQueryData(['user-data'], 'private');
    act(() =>
      store.setSession({ userId: 'one', accessToken: 'token-two', accessTokenExpiresAt: expires }),
    );
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith('token-two'));
    expect(query?.getQueryData(['user-data'])).toBe('private');
    expect(mocks.socket.disconnect).toHaveBeenCalledTimes(1);
    act(() => store.clearSession());
    expect(mocks.socket.disconnect).toHaveBeenCalledTimes(2);
    expect(query?.getQueryData(['user-data'])).toBeUndefined();
    expect(persist).not.toHaveBeenCalled();
  });

  it('updates the root theme for system changes and detaches the listener on unmount', () => {
    const changes = new EventTarget();
    let matches = false;
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        // The provider queries light: light-preference reports matches=true.
        return query.includes('light') && matches;
      },
      addEventListener: changes.addEventListener.bind(changes),
      removeEventListener: changes.removeEventListener.bind(changes),
    }));
    const view = render(<ThemeProvider>test</ThemeProvider>);
    // SYSTEM with no/other preference (not light) resolves dark by default.
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    matches = true;
    act(() => {
      changes.dispatchEvent(new Event('change'));
    });
    // An explicit light preference turns SYSTEM light.
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    view.rerender(<ThemeProvider theme="DARK">test</ThemeProvider>);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    view.rerender(<ThemeProvider theme="LIGHT">test</ThemeProvider>);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    view.unmount();
    changes.dispatchEvent(new Event('change'));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
