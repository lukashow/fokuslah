import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ExtensionLoginTokenCard } from './extension-login-token-card';

const postMock = vi.fn();

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
}));

vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href }: { children?: ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

vi.mock('@/features/users/hooks', () => ({
  useMeQuery: () => ({ data: { email: 'student@fokuslah.test' } }),
}));

vi.mock('@/lib/api-client', () => ({
  api: {
    POST: (...args: unknown[]) => postMock(...args),
  },
}));

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ExtensionLoginTokenCard />
    </QueryClientProvider>,
  );
}

describe('ExtensionLoginTokenCard', () => {
  it('generates and displays an 8-char code with the user email and copy controls', async () => {
    postMock.mockResolvedValueOnce({
      data: {
        token: 'K7P9M2X4',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      },
      error: undefined,
    });

    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'extensionLoginGenerate' }));

    await waitFor(() => {
      expect(screen.getByTestId('extension-login-code').textContent).toBe('K7P9M2X4');
    });
    expect(postMock).toHaveBeenCalledWith('/auth/extension-login-token');
    expect(screen.getByText('student@fokuslah.test')).toBeTruthy();
    expect(screen.getByText('extensionLoginHint')).toBeTruthy();
  });

  it('shows an accessible alert when token generation fails', async () => {
    postMock.mockResolvedValueOnce({
      data: undefined,
      error: { error: { code: 'RATE_LIMITED' } },
    });

    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'extensionLoginGenerate' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('extensionLoginError');
    });
  });
});
