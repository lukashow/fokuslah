import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EXTENSION_STORE_URLS } from '@/lib/extension-store-urls';
import { ANDROID_APK_URLS } from '@/lib/android-download-urls';

type Device = { type: string; platform: string; revokedAt: string | null };
const fixture = vi.hoisted(() => ({
  devices: [] as Device[],
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: { edition: string }) =>
    values ? key + ' ' + values.edition : key,
  useFormatter: () => ({ dateTime: () => 'date' }),
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('@/features/devices', () => ({
  useDevicesQuery: () => ({ data: fixture.devices, isPending: false, isError: false }),
}));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({ session: { userId: 'owner' } }),
}));
vi.mock('@/features/users/hooks', () => ({
  useMeQuery: () => ({
    data: {
      id: 'owner',
      email: 'member@example.com',
      preferences: { timezone: 'UTC' },
      onboarding: {},
    },
  }),
}));
vi.mock('@/lib/api-client', () => ({
  api: {
    GET: vi.fn(async () => ({ data: { configured: false } })),
    POST: vi.fn(),
  },
}));
vi.mock('./logged-in-devices', () => ({ LoggedInDevices: () => null }));
vi.mock('./extension-login-token-card', () => ({ ExtensionLoginTokenCard: () => null }));

import { DeviceIntegrationSettings } from './device-integration';

function renderSettings() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DeviceIntegrationSettings />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  fixture.devices = [];
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

afterEach(cleanup);

it('opens the Android setup flow with the invite and public install paths', () => {
  renderSettings();
  fireEvent.click(screen.getAllByRole('button', { name: 'setupGuide' })[0]);
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByText('title')).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('button', { name: /audiences.public.title/ }));
  expect(within(dialog).getByText('public.title')).toBeTruthy();
  expect(within(dialog).getByText('public.adbNote')).toBeTruthy();
});

it('opens the standard extension setup with the direct store listings', () => {
  renderSettings();
  fireEvent.click(screen.getAllByRole('button', { name: 'setupGuide' })[1]);
  const dialog = screen.getByRole('dialog');
  const chrome = within(dialog).getByRole('link', { name: /install.chrome/ });
  const firefox = within(dialog).getByRole('link', { name: /install.firefox/ });
  expect(chrome.getAttribute('href')).toBe(EXTENSION_STORE_URLS.chrome);
  expect(firefox.getAttribute('href')).toBe(EXTENSION_STORE_URLS.firefox);
  expect(within(dialog).getByText('login.title')).toBeTruthy();
});

it('marks non-revoked Android and browser-extension registrations', () => {
  fixture.devices = [
    { type: 'ANDROID', platform: 'ANDROID', revokedAt: null },
    { type: 'BROWSER_EXTENSION', platform: 'CHROME', revokedAt: null },
    { type: 'BROWSER_EXTENSION', platform: 'FIREFOX', revokedAt: '2026-12-07' },
  ];
  renderSettings();
  const android = screen.getByText('androidApp').closest('div')!;
  const extension = screen.getByText('extensionApp').closest('div')!;
  expect(within(android).getAllByRole('img', { name: 'detected' }).length).toBeGreaterThan(0);
  expect(within(extension).getAllByRole('img', { name: 'detected' }).length).toBeGreaterThan(0);
  expect(screen.getByRole('link', { name: /androidEditions.standard/ }).getAttribute('href')).toBe(
    ANDROID_APK_URLS.standard,
  );
  expect(screen.getByRole('link', { name: /androidEditions.extended/ }).getAttribute('href')).toBe(
    ANDROID_APK_URLS.extended,
  );
  expect(screen.getByRole('link', { name: /chrome/ }).getAttribute('href')).toBe(
    EXTENSION_STORE_URLS.chrome,
  );
});

it('uses the native install prompt and waits for the browser installation event', async () => {
  renderSettings();
  const pwa = screen.getByText('browserApp').closest('div')!;
  const install = within(pwa).getByRole('button', { name: 'installAction' });
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome: 'accepted' }),
  });
  await act(async () => window.dispatchEvent(event));
  fireEvent.click(install);
  await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
  expect(within(pwa).getByRole('img', { name: 'notDetected' })).toBeTruthy();
  await act(async () => window.dispatchEvent(new Event('appinstalled')));
  expect(within(pwa).getByRole('img', { name: 'detected' })).toBeTruthy();
});

it('shows install instructions when the browser does not offer an install prompt', () => {
  renderSettings();
  fireEvent.click(screen.getByRole('button', { name: 'installAction' }));
  expect(within(screen.getByRole('dialog')).getByText('installHint')).toBeTruthy();
});
