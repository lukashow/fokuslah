import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useScreenSetup } from './screen-setup';

const consent = vi.fn();
let requestFallback: ReturnType<typeof vi.fn>;
let pick: ReturnType<typeof vi.fn>;
vi.mock('@/lib/api-client', () => ({
  api: { POST: (...args: unknown[]) => (consent(...args), Promise.resolve({ data: {} })) },
}));
vi.mock('@/providers/auth-provider', () => ({ useAuthStore: () => 'owner' }));
vi.mock('@/stores/auth', () => ({
  getAuthStore: () => ({ getState: () => ({ session: { userId: 'owner' } }) }),
}));
vi.mock('@/features/users/hooks', () => ({ userKeys: { preferences: ['user'] } }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('../use-share-control', () => ({
  useShareControl: (
    _session: unknown,
    _connection: unknown,
    selected: boolean,
    browserOnly: boolean,
  ) => ({
    owner: 'owner',
    scope: { owner: 'owner', connection: 'conn' },
    source: {
      read: () => ({}),
      refresh: vi.fn(),
      requestFallback: (...a: unknown[]) => requestFallback(...a),
    },
    binding: { readiness: browserOnly || !selected ? 'MISSING' : 'READY' },
    lease: { for: vi.fn(() => null) },
    share: null,
    ready: () => true,
    pick: (...a: unknown[]) => pick(...a),
    picking: false,
    failure: false,
    notShared: false,
    stoppedByConsent: false,
    stop: vi.fn(),
    retry: vi.fn(),
  }),
}));
vi.mock('../screen-consent', () => ({ listenScreenStop: () => () => undefined }));
// The shared design barrel re-exports PillLink via the i18n navigation chain.
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
afterEach(() => vi.clearAllMocks());

describe('AC-SCR-23 (client): direct screen-share setup flow', () => {
  const picker = () =>
    vi.fn(async (authorize: () => Promise<boolean>) => {
      expect(consent).not.toHaveBeenCalled();
      return (await authorize()) ? 'shared' : 'failure';
    });
  it('consent accept requests the browser-only lease and opens the picker in one gesture', async () => {
    requestFallback = vi.fn(() => Promise.resolve(true));
    pick = picker();
    const hook = renderHook(() => useScreenSetup('conn'));
    act(() => hook.result.current.select());
    expect(hook.result.current.dialog).toBe(true);
    await act(async () => {
      await hook.result.current.accept();
    });
    await waitFor(() => expect(hook.result.current.selected).toBe(true));
    expect(consent).toHaveBeenCalledWith('/users/me/consents', {
      body: { type: 'SCREEN_MONITORING' },
    });
    expect(requestFallback).toHaveBeenCalledWith(hook.result.current.control.scope);
    expect(pick).toHaveBeenCalledOnce();
    expect(hook.result.current.dialog).toBe(false);
    hook.unmount();
  });

  it('flags an error when the browser-only lease is denied', async () => {
    requestFallback = vi.fn(() => Promise.resolve(false));
    pick = picker();
    const hook = renderHook(() => useScreenSetup('conn'));
    act(() => hook.result.current.select());
    await act(async () => {
      await hook.result.current.accept();
    });
    await waitFor(() => expect(hook.result.current.error).toBe(true));
    expect(pick).toHaveBeenCalledOnce();
    expect(hook.result.current.selected).toBe(false);
    hook.unmount();
  });

  it('leaves SCREEN unchecked and does not write consent when the picker is cancelled', async () => {
    requestFallback = vi.fn(() => Promise.resolve(true));
    pick = vi.fn(async () => 'notShared');
    const hook = renderHook(() => useScreenSetup('conn'));
    act(() => hook.result.current.select());
    await act(async () => {
      await hook.result.current.accept();
    });
    expect(hook.result.current.selected).toBe(false);
    expect(requestFallback).not.toHaveBeenCalled();
    expect(consent).not.toHaveBeenCalled();
    expect(pick).toHaveBeenCalledOnce();
    hook.unmount();
  });
});
