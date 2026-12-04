import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BlockingPrivacySettings } from './consent-settings';

const requests = vi.hoisted(() => ({
  GET: vi.fn(),
  PATCH: vi.fn(),
  POST: vi.fn(),
  DELETE: vi.fn(),
}));
vi.mock('@/lib/api-client', () => ({ api: requests }));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('next-intl', () => ({
  useTranslations: (namespace: string) => (key: string) => namespace + '.' + key,
}));
const identity = vi.hoisted(() => ({ owner: 'owner', subscribe: vi.fn() }));
vi.mock('@/stores/auth', () => ({
  getAuthStore: () => ({
    getState: () => ({ session: { userId: identity.owner } }),
    subscribe: identity.subscribe,
  }),
}));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (read: (state: { session: { userId: string } }) => unknown) =>
    read({ session: { userId: 'owner' } }),
}));
beforeEach(() => {
  vi.resetAllMocks();
  identity.owner = 'owner';
  identity.subscribe.mockReturnValue(() => {});
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <BlockingPrivacySettings />
    </QueryClientProvider>,
  );
}
it('uses only the nudge preference, independently of browser enrichment and SCREEN consent', async () => {
  let enabled = true;
  const prefs = () => ({
    browserNudgesEnabled: enabled,
    browserEnrichmentConsentAt: 'current',
    screenConsentAt: 'current',
  });
  requests.GET.mockImplementation(async () => ({ data: prefs() }));
  requests.PATCH.mockImplementation(async () => {
    enabled = false;
    return { data: prefs() };
  });
  mount();
  const nudge = await screen.findByRole('switch', { name: 'blocking.privacy.nudgeTitle' });
  expect(nudge.getAttribute('aria-checked')).toBe('true');
  fireEvent.click(nudge);
  await waitFor(() => expect(nudge.getAttribute('aria-checked')).toBe('false'));
  expect(requests.PATCH).toHaveBeenCalledWith('/users/me/preferences', {
    body: { browserNudgesEnabled: false },
    signal: expect.any(AbortSignal),
  });
  // CR-0024: enrichment settings no longer exist in this panel.
  expect(
    screen.queryByRole('button', { name: 'screen.settings.enrichmentRevoke' }),
  ).toBeNull();
  expect(requests.POST).not.toHaveBeenCalled();
  expect(requests.DELETE).not.toHaveBeenCalled();
});
it('never queues a nudge decision to replay on reconnect or sends one from a stale account view', async () => {
  requests.GET.mockResolvedValue({
    data: { browserNudgesEnabled: false, browserEnrichmentConsentAt: null },
  });
  mount();
  const nudge = await screen.findByRole('switch');
  const network = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  onlineManager.setOnline(false);
  fireEvent.click(nudge);
  await screen.findByRole('alert');
  expect(requests.PATCH).not.toHaveBeenCalled();
  network.mockReturnValue(true);
  onlineManager.setOnline(true);
  identity.owner = 'replacement';
  fireEvent.click(nudge);
  await waitFor(() => expect((nudge as HTMLButtonElement).disabled).toBe(false));
  expect(requests.PATCH).not.toHaveBeenCalled();
});
it('aborts the issued write if the signed-in owner changes, including any SDK auth replay', async () => {
  requests.GET.mockResolvedValue({
    data: { browserNudgesEnabled: false, browserEnrichmentConsentAt: null },
  });
  requests.PATCH.mockImplementation(
    (_path, { signal }: { signal: AbortSignal }) =>
      new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new Error('changed')));
      }),
  );
  mount();
  fireEvent.click(await screen.findByRole('switch'));
  await waitFor(() => expect(requests.PATCH).toHaveBeenCalledOnce());
  identity.owner = 'replacement';
  const handler = identity.subscribe.mock.calls[0]?.[0];
  handler({ session: { userId: identity.owner } });
  await screen.findByRole('alert');
  expect(requests.PATCH.mock.calls[0]?.[1].signal.aborted).toBe(true);
  expect(requests.PATCH).toHaveBeenCalledTimes(1);
});
it('a failed account update leaves the server state visible and reports failure', async () => {
  requests.GET.mockResolvedValue({
    data: { browserNudgesEnabled: false, browserEnrichmentConsentAt: null },
  });
  requests.PATCH.mockResolvedValue({ error: new Error('unavailable') });
  mount();
  const nudge = await screen.findByRole('switch', { name: 'blocking.privacy.nudgeTitle' });
  fireEvent.click(nudge);
  expect((await screen.findByRole('alert')).textContent).toBe('blocking.privacy.nudgeError');
  expect(nudge.getAttribute('aria-checked')).toBe('false');
  expect(screen.queryByRole('button', { name: 'screen.settings.enrichmentGrant' })).toBeNull();
});
