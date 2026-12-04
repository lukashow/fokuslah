// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '../../messages/en.json';
import { getAuthStore } from '../../stores/auth';
import { AuthGate } from './auth-gate';

vi.mock('@/providers/auth-provider', async () => {
  const { useStore } = await import('zustand');
  const { getAuthStore: store } = await import('../../stores/auth');
  return {
    useAuthStore: <T,>(select: (state: ReturnType<ReturnType<typeof store>['getState']>) => T) =>
      useStore(store(), select),
  };
});

function renderGate() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AuthGate>
        <p>page content</p>
      </AuthGate>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => getAuthStore().setState({ session: null, restored: false }));
afterEach(cleanup);

describe('AuthGate', () => {
  it('holds page content until the session restore settles', () => {
    renderGate();
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe(messages.shell.restoring);
    expect(screen.queryByText('page content')).toBeNull();
    act(() => getAuthStore().getState().markRestored());
    expect(screen.getByText('page content')).toBeTruthy();
  });

  it('renders immediately when a session already exists', () => {
    getAuthStore()
      .getState()
      .setSession({ accessToken: 't', accessTokenExpiresAt: '2026-01-01T00:00:00Z', userId: 'u' });
    renderGate();
    expect(screen.getByText('page content')).toBeTruthy();
  });
});
