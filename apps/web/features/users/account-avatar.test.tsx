import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { AccountAvatar } from './account-avatar';

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/components/design', () => ({ PillButton: 'button' }));
vi.mock('@/lib/api-client', () => ({ api: {} }));
vi.mock('./hooks', () => ({ userKeys: { me: ['users', 'me'] } }));

it('opens the photo picker from the labeled pencil and only shows a badge for a saved status', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const element = document.createElement('div');
  const root = createRoot(element);
  const query = new QueryClient();
  const renderAvatar = (status: 'ONLINE' | 'NONE') => (
    <QueryClientProvider client={query}>
      <AccountAvatar
        owner="account"
        initials="A"
        present={false}
        status={status}
        statusLabel="Online"
      />
    </QueryClientProvider>
  );
  try {
    await act(async () => root.render(renderAvatar('ONLINE')));
    const pencil = element.querySelector<HTMLButtonElement>('button[aria-label="changePhoto"]');
    const field = element.querySelector<HTMLInputElement>('input[type="file"]');
    if (!pencil || !field) throw new Error('Missing photo picker control');
    expect(pencil.textContent).toBe('');
    expect(pencil.getAttribute('aria-controls')).toBe(field.id);
    const open = vi.spyOn(field, 'click').mockImplementation(() => undefined);
    pencil.click();
    expect(open).toHaveBeenCalledOnce();
    expect(element.querySelector('[title="Online"]')?.textContent).toBe('Online');

    await act(async () => root.render(renderAvatar('NONE')));
    expect(element.querySelector('[title="Online"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    query.clear();
    vi.unstubAllGlobals();
  }
});
