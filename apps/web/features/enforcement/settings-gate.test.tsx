import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BlockingSettings } from './blocking-settings';
const gate = vi.hoisted(() => vi.fn());
const child = vi.hoisted(() => vi.fn(() => null));
vi.mock('./blocking-api', () => ({
  useBlockingSettings: gate,
  useLiveBlockingSettings: () => undefined,
}));
vi.mock('@/lib/catalog-query', () => ({ useCatalogOwner: () => 'owner' }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/components/catalog/presentation', () => ({
  CatalogHeading: () => null,
  Failure: () => null,
  Loading: () => null,
  SessionPending: () => null,
}));
vi.mock('@/components/catalog/settings-links', () => ({ CatalogSettingsLinks: () => null }));
vi.mock('./policy-settings', () => ({ PolicySettings: child }));
vi.mock('./lists', () => ({ BlockingLists: child }));
vi.mock('./registration-status', () => ({ RegistrationStatus: child }));
vi.mock('./unlock-settings', () => ({ UnlockSettings: child }));
vi.mock('./consent-settings', () => ({ BlockingPrivacySettings: child }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it('a browser-on web build mounts no child editors when the API has disabled the feature', () => {
  gate.mockReturnValue({
    isError: true,
    error: { error: { code: 'FEATURE_DISABLED', message: 'Unavailable', requestId: 'test' } },
  });
  render(<BlockingSettings />);
  expect(screen.getByRole('status').textContent).toBe('unavailable');
  expect(child).not.toHaveBeenCalled();
});
it('waits for server confirmation before mounting editors from other milestones', () => {
  gate.mockReturnValue({ isError: false, isSuccess: false });
  const view = render(<BlockingSettings />);
  expect(child).not.toHaveBeenCalled();
  gate.mockReturnValue({ isError: false, isSuccess: true });
  view.rerender(<BlockingSettings />);
  expect(child).toHaveBeenCalledTimes(5);
});
