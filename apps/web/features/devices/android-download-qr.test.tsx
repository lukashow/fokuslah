import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AndroidInstallDialog } from '@/features/focus-sessions/components/android-install-dialog';
import { AndroidSetupDialog } from '@/features/users/onboarding/android-setup-dialog';

const fixture = vi.hoisted(() => ({
  toDataURL: vi.fn(async (_url: string) => 'data:image/png;base64,AA=='),
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: { edition: string }) =>
    values ? key + ' ' + values.edition : key,
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('qrcode', () => ({ toDataURL: fixture.toDataURL }));

beforeEach(() => {
  fixture.toDataURL.mockClear();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

afterEach(cleanup);

it('shows scannable Standard and Extended choices, not APK links, in public onboarding', async () => {
  render(<AndroidSetupDialog onDismiss={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /audiences.public.title/ }));
  const dialog = screen.getByRole('dialog');
  expect(
    await within(dialog).findByRole('img', { name: 'androidQr androidEditions.standard' }),
  ).toBeTruthy();
  expect(
    await within(dialog).findByRole('img', { name: 'androidQr androidEditions.extended' }),
  ).toBeTruthy();
  expect(within(dialog).queryByRole('link')).toBeNull();
  expect(fixture.toDataURL.mock.calls.map(([url]) => url)).toEqual([
    'https://fokuslah.lukas.how/downloads/android-latest?edition=standard',
    'https://fokuslah.lukas.how/downloads/android-latest',
  ]);
});

it('shows only the blocking-capable Extended QR in focus-session setup', async () => {
  render(<AndroidInstallDialog onDismiss={vi.fn()} />);
  const dialog = screen.getByRole('dialog');
  expect(
    await within(dialog).findByRole('img', { name: 'androidQr androidEditions.extended' }),
  ).toBeTruthy();
  expect(
    within(dialog).queryByRole('img', { name: 'androidQr androidEditions.standard' }),
  ).toBeNull();
  expect(within(dialog).getByText('androidBlockingFeature')).toBeTruthy();
  expect(within(dialog).queryByRole('link')).toBeNull();
  expect(fixture.toDataURL.mock.calls.map(([url]) => url)).toEqual([
    'https://fokuslah.lukas.how/downloads/android-latest',
  ]);
});

it('links to the Google Play internal testing invite and listing in invited onboarding', () => {
  render(<AndroidSetupDialog onDismiss={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /audiences.invited.title/ }));
  const dialog = screen.getByRole('dialog');
  const inviteLink = within(dialog).getByRole('link', { name: 'invited.inviteLink' });
  const playLink = within(dialog).getByRole('link', { name: 'invited.playLink' });
  expect(inviteLink.getAttribute('href')).toBe(
    'https://play.google.com/apps/internaltest/4701490792329072223',
  );
  expect(playLink.getAttribute('href')).toBe(
    'https://play.google.com/store/apps/details?id=com.stuckqueuevalley.fokuslah',
  );
});
