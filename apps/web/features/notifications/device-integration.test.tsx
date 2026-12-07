import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Device = { type: string; platform: string; revokedAt: string | null };
const fixture = vi.hoisted(() => ({
  devices: [] as Device[],
  toDataURL: vi.fn(async (_url: string) => 'data:image/png;base64,AA=='),
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: { edition: string }) =>
    values ? key + ' ' + values.edition : key,
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('@/features/devices', () => ({
  useDevicesQuery: () => ({ data: fixture.devices, isPending: false, isError: false }),
}));
vi.mock('./logged-in-devices', () => ({ LoggedInDevices: () => null }));
vi.mock('./extension-login-token-card', () => ({ ExtensionLoginTokenCard: () => null }));
vi.mock('qrcode', () => ({ toDataURL: fixture.toDataURL }));

import { DeviceIntegrationSettings } from './device-integration';

beforeEach(() => {
  fixture.devices = [];
  fixture.toDataURL.mockClear();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

afterEach(cleanup);

it('opens both locally generated Android edition QR codes without download buttons', async () => {
  render(<DeviceIntegrationSettings />);
  fireEvent.click(screen.getByRole('button', { name: /androidApp/ }));
  const dialog = screen.getByRole('dialog');
  await waitFor(() => expect(fixture.toDataURL).toHaveBeenCalledTimes(2));
  const targets = fixture.toDataURL.mock.calls.map(([url]) => url);
  expect(targets).toEqual([
    window.location.origin + '/downloads/android-latest?edition=standard',
    window.location.origin + '/downloads/android-latest',
  ]);
  expect(
    await within(dialog).findByRole('img', { name: 'androidQr androidEditions.extended' }),
  ).toBeTruthy();
  expect(
    within(dialog).getByRole('img', { name: 'androidQr androidEditions.standard' }),
  ).toBeTruthy();
  expect(
    within(dialog).getByRole('heading', {
      name: /androidEditions.extended.*androidBlockingFeature/,
    }),
  ).toBeTruthy();
  expect(within(dialog).queryByRole('link')).toBeNull();
});

it('links to both stores and only marks non-revoked device registrations', () => {
  fixture.devices = [
    { type: 'ANDROID', platform: 'ANDROID', revokedAt: null },
    { type: 'BROWSER_EXTENSION', platform: 'CHROME', revokedAt: null },
    { type: 'BROWSER_EXTENSION', platform: 'FIREFOX', revokedAt: '2026-12-07' },
  ];
  render(<DeviceIntegrationSettings />);
  const android = screen.getByRole('button', { name: /androidApp/ });
  const chrome = screen.getByRole('link', { name: /chrome/ });
  const firefox = screen.getByRole('link', { name: /firefox/ });
  expect(within(android).getByRole('img', { name: 'detected' })).toBeTruthy();
  expect(within(chrome).getByRole('img', { name: 'detected' })).toBeTruthy();
  expect(within(firefox).getByRole('img', { name: 'notDetected' })).toBeTruthy();
  expect(chrome.getAttribute('href')).toContain('chromewebstore.google.com/detail/');
  expect(firefox.getAttribute('href')).toContain('addons.mozilla.org');
});

it('uses the native install prompt and waits for the browser installation event', async () => {
  render(<DeviceIntegrationSettings />);
  const pwa = screen.getByRole('button', { name: /browserApp/ });
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome: 'accepted' }),
  });
  await act(async () => window.dispatchEvent(event));
  fireEvent.click(pwa);
  await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
  expect(within(pwa).getByRole('img', { name: 'notDetected' })).toBeTruthy();
  await act(async () => window.dispatchEvent(new Event('appinstalled')));
  expect(within(pwa).getByRole('img', { name: 'detected' })).toBeTruthy();
});

it('shows install instructions when the browser does not offer an install prompt', () => {
  render(<DeviceIntegrationSettings />);
  fireEvent.click(screen.getByRole('button', { name: /browserApp/ }));
  expect(within(screen.getByRole('dialog')).getByText('installHint')).toBeTruthy();
});
