import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ dateTime: () => 'formatted-date' }),
}));
vi.mock('@/components/design', () => ({
  Surface: ({ children }: { children?: ReactNode }) => <section>{children}</section>,
  PillButton: ({
    children,
    onClick,
    disabled,
  }: {
    children?: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <button type="button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
  pillButtonClasses: () => '',
}));
vi.mock('@/lib/api-client', () => ({ api: { POST: fixture.post } }));

const { AccountAccessToken } = await import('./account-access-token');

function renderToken() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AccountAccessToken ownerId="user-1" email="member@example.com" timezone="Asia/Kuching" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  fixture.post.mockReset().mockResolvedValue({
    data: { token: 'ABCD1234', expiresAt: new Date(Date.now() + 300_000).toISOString() },
  });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

afterEach(cleanup);

describe('AccountAccessToken', () => {
  it('reports an unconfigured token and asks before generating', async () => {
    renderToken();

    expect(screen.getByText('notConfigured')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'generate' }));

    expect(screen.getByText('confirmFirstTitle')).toBeTruthy();
    expect(fixture.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'confirm' }));
    expect(await screen.findByText('ABCD1234')).toBeTruthy();
    expect(fixture.post).toHaveBeenCalledWith('/auth/extension-login-token');
    expect(screen.getByText('generatedOn')).toBeTruthy();
    expect(screen.getByText('once')).toBeTruthy();
    expect(
      window.localStorage.getItem('fokuslah:extension-token-generated-at:user-1'),
    ).toBeTruthy();
  });

  it('warns that regenerating invalidates the old token', () => {
    window.localStorage.setItem(
      'fokuslah:extension-token-generated-at:user-1',
      new Date().toISOString(),
    );
    renderToken();

    expect(screen.getByText('generatedOn')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'regenerate' }));
    expect(screen.getByText('confirmTitle')).toBeTruthy();
    expect(screen.getByText('confirmBody')).toBeTruthy();
  });

  it('shows the extension preview inside the how-to dropdown', () => {
    renderToken();
    expect(screen.getByText('howTo')).toBeTruthy();
    expect(screen.getByText('howToBody')).toBeTruthy();
    expect(screen.getByDisplayValue('member@example.com')).toBeTruthy();
  });
});
