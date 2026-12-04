import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useScreenSetup } from './screen-setup';

const consent = vi.fn();
let requestFallback: ReturnType<typeof vi.fn>;
let pick: ReturnType<typeof vi.fn>;
vi.mock('@/lib/api-client', () => ({
  api: { POST: (...args: unknown[]) => (consent(...args), Promise.resolve({ data: {} })) },
}));
vi.mock('@/lib/env', () => ({ isScreenBindingEnabled: () => bindingFlag }));
let bindingFlag = false;
vi.mock('@/providers/auth-provider', () => ({ useAuthStore: () => 'owner' }));
vi.mock('@/stores/auth', () => ({
  getAuthStore: () => ({ getState: () => ({ session: { userId: 'owner' } }) }),
}));
vi.mock('@/features/users/hooks', () => ({ userKeys: { preferences: ['user'] } }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('../use-share-control', () => ({
  useShareControl: (_session: unknown, _connection: unknown, selected: boolean, browserOnly: boolean) => ({
    owner: 'owner',
    scope: { owner: 'owner', connection: 'conn' },
    source: { read: () => ({}), requestFallback: (...a: unknown[]) => requestFallback(...a) },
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
  it('consent accept requests the browser-only lease and opens the picker in one gesture', async () => {
    bindingFlag = false;
    requestFallback = vi.fn(() => Promise.resolve(true));
    pick = vi.fn();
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
    bindingFlag = false;
    requestFallback = vi.fn(() => Promise.resolve(false));
    pick = vi.fn();
    const hook = renderHook(() => useScreenSetup('conn'));
    act(() => hook.result.current.select());
    await act(async () => {
      await hook.result.current.accept();
    });
    await waitFor(() => expect(hook.result.current.error).toBe(true));
    expect(pick).not.toHaveBeenCalled();
    hook.unmount();
  });

  it('keeps the two-path flow when the binding flag is on', async () => {
    bindingFlag = true;
    requestFallback = vi.fn(() => Promise.resolve(true));
    pick = vi.fn();
    const hook = renderHook(() => useScreenSetup('conn'));
    act(() => hook.result.current.select());
    await act(async () => {
      await hook.result.current.accept();
    });
    await waitFor(() => expect(hook.result.current.selected).toBe(true));
    expect(requestFallback).not.toHaveBeenCalled();
    expect(pick).not.toHaveBeenCalled();
    expect(hook.result.current.browserOnly).toBe(false);
    hook.unmount();
  });
});
