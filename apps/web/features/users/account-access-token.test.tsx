import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));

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
vi.mock('@/lib/api-client', () => ({ api: { POST: fixture.post, GET: fixture.get } }));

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
  fixture.get.mockReset().mockResolvedValue({ data: { configured: false } });
  fixture.post.mockReset().mockResolvedValue({
    data: { token: 'ABCD1234', generatedAt: new Date().toISOString() },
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

    expect(await screen.findByText('notConfigured')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'generate' }));

    expect(screen.getByText('confirmFirstTitle')).toBeTruthy();
    expect(fixture.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'confirm' }));
    expect(await screen.findByText('ABCD1234')).toBeTruthy();
    expect(fixture.post).toHaveBeenCalledWith('/auth/extension-login-token', {
      body: { intent: 'GENERATE' },
    });
    expect(screen.getByText('generatedOn')).toBeTruthy();
    expect(screen.getByText('once')).toBeTruthy();
  });

  it('warns that regenerating remotely configured tokens invalidates the old token', async () => {
    fixture.get.mockResolvedValue({ data: { configured: true } });
    renderToken();

    expect(await screen.findByText('configured')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'regenerate' }));
    expect(screen.getByText('confirmTitle')).toBeTruthy();
    expect(screen.getByText('confirmBody')).toBeTruthy();
    expect(fixture.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'confirm' }));
    expect(await screen.findByText('ABCD1234')).toBeTruthy();
    expect(fixture.post).toHaveBeenCalledWith('/auth/extension-login-token', {
      body: { intent: 'REGENERATE' },
    });
  });

  it('shows the extension preview inside the how-to dropdown', () => {
    renderToken();
    expect(screen.getByText('howTo')).toBeTruthy();
    expect(screen.getByText('howToBody')).toBeTruthy();
    const preview = screen.getByText('howTo').closest('details')!;
    expect(within(preview).getByDisplayValue('member@example.com')).toBeTruthy();
    expect(within(preview).getByLabelText('passwordLabel')).toBeTruthy();
  });

  it('shows a separate Web how-to with the actual sign-in token field', () => {
    renderToken();
    const preview = screen.getByText('howToWeb').closest('details')!;
    expect(within(preview).getByText('howToWebBody')).toBeTruthy();
    expect(within(preview).getByDisplayValue('member@example.com')).toBeTruthy();
    expect(within(preview).getByLabelText('signInToken')).toBeTruthy();
    expect(within(preview).queryByLabelText('passwordLabel')).toBeNull();
  });
});
