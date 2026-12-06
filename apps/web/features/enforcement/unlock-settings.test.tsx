import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { UnlockSettings } from './unlock-settings';

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock('@/lib/api-client', () => ({ api }));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('next-intl', () => ({
  useFormatter: () => ({ dateTime: () => '' }),
  useTranslations: () => Object.assign((key: string) => key, { has: () => false }),
}));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (read: (s: { session: { userId: string; accessToken: string } }) => unknown) =>
    read({ session: { userId: 'owner', accessToken: 'fixture' } }),
}));
vi.mock('@/stores/auth', () => ({
  getAuthStore: () => ({
    getState: () => ({ session: { userId: 'owner' } }),
    subscribe: () => () => undefined,
  }),
}));
beforeEach(() => {
  api.POST.mockReset();
  const now = Date.now();
  api.GET.mockImplementation(async (path: string) => ({
    data:
      path === '/enforcement/state'
        ? {
            version: 1,
            computedAt: new Date(now).toISOString(),
            validUntil: new Date(now + 60000).toISOString(),
            focusLock: { active: false },
            dailyLock: { active: false, progressMinutes: 0, targetMinutes: null },
            web: { mode: 'OFF', blockedDomains: [], allowedDomains: [] },
            android: {
              active: false,
              blockedPackages: [],
              suppressNotifications: false,
              notificationSuppressionMode: 'BLOCKED_APPS',
            },
          }
        : path === '/focus-sessions/active'
          ? { session: null }
          : { locale: 'en', timezone: 'UTC' },
  }));
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
async function mount() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <UnlockSettings />
    </QueryClientProvider>,
  );
  const trigger = await screen.findByRole('button', { name: 'emergency' });
  fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog'),
    input = screen.getByRole('textbox', { name: 'phrase' });
  fireEvent.change(input, { target: { value: 'I choose to break my focus' } });
  return { trigger, dialog, form: input.closest('form') as HTMLFormElement };
}
it('a pending audited unlock cannot be closed, reset and sent twice', async () => {
  let finish: () => void = () => undefined;
  api.POST.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = async () => resolve(await api.GET('/enforcement/state'));
      }),
  );
  const { dialog, form, trigger } = await mount();
  fireEvent.submit(form);
  fireEvent.submit(form);
  await waitFor(() => expect(api.POST).toHaveBeenCalledTimes(1));
  expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'cancel' }));
  fireEvent.click(trigger);
  fireEvent.submit(form);
  expect(dialog.hasAttribute('open')).toBe(true);
  expect(api.POST).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  await waitFor(() => expect(dialog.hasAttribute('open')).toBe(false));
});
it('does not queue an offline unlock for later delivery', async () => {
  const { form } = await mount();
  onlineManager.setOnline(false);
  const connectivity = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  fireEvent.submit(form);
  await screen.findByRole('alert');
  connectivity.mockReturnValue(true);
  await act(async () => onlineManager.setOnline(true));
  expect(api.POST).not.toHaveBeenCalled();
});
