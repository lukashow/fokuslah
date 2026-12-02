import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_PREFERENCES, type FocusSessionState } from '@fokuslah/schemas';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type ScreenBinding, type BindingSource } from './browser-binding';
import { useScreenRuntime } from './use-screen-runtime';
import { ScreenLease } from './screen-lease';
import { notifyTargetChange } from './screen-consent';
const ports = vi.hoisted(() => ({
  upload: vi.fn(),
  quota: {
    data: { usedToday: 0, limit: 600, resetsAt: '2099-01-01T00:00:00.000Z' },
    refetch: vi.fn(),
  },
}));
vi.mock('./api/screen-checks', () => ({
  useScreenQuota: () => ports.quota,
  uploadScreen: ports.upload,
  screenPrefsKey: (owner: string) => ['verified', owner],
}));
vi.mock('@/stores/auth', () => ({
  getAuthStore: () => ({ getState: () => ({ session: { userId: 'owner' } }) }),
}));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe('owner, stream and consent boundary at the React host', () => {
  it('aborts pending calls on target/consent changes; refreshing keeps the same share, revoked consent releases it', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('BroadcastChannel', undefined);
    const q = new QueryClient(),
      lease = new ScreenLease(),
      id = 'session',
      owner = 'owner';
    const share = {
      surface: 'monitor',
      isLive: vi.fn(() => true),
      stop: vi.fn(),
      capture: vi.fn(async () => new Blob(['jpeg'], { type: 'image/jpeg' })),
    };
    lease.attach(owner, id, share);
    const token = lease.shareToken(owner, id, share)!;
    const binding: ScreenBinding = {
      readiness: 'READY',
      privacy: 'ELIGIBLE',
      generation: 1,
      matchedShareToken: token,
    };
    const source: BindingSource = {
      read: () => binding,
      refresh: () => undefined,
      subscribe: () => () => undefined,
    };
    const state = {
      id,
      monitoringConfig: { ...DEFAULT_PREFERENCES.monitoringDefaults, components: ['SCREEN'] },
      tasks: [],
      isHost: true,
      hostConnected: true,
      status: 'ACTIVE',
      currentPhase: 'FOCUS',
      runState: 'RUNNING',
    } as unknown as FocusSessionState;
    const c = {
      share,
      owner,
      lease,
      binding,
      source,
      scope: { owner, connection: 'socket', sessionId: id, shareToken: token },
      ready: () => true,
      pick: async () => undefined,
      picking: false,
      failure: false,
      stoppedByConsent: false,
      stop: () => undefined,
      retry: () => undefined,
    };
    const key = ['verified', owner],
      grant = { screenConsentAt: '2026-12-01T00:00:00.000Z' };
    q.setQueryData(key, grant);
    const attempts: AbortSignal[] = [];
    ports.upload.mockImplementation((_id, _socket, _image, _at, signal: AbortSignal) => {
      attempts.push(signal);
      return new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }),
      );
    });
    const host = renderHook(() => useScreenRuntime(state, c, true, 0, undefined), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={q}>{children}</QueryClientProvider>
      ),
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(attempts).toHaveLength(1);
    await act(async () => {
      notifyTargetChange();
    });
    expect(attempts[0]?.aborted).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(attempts).toHaveLength(2);
    await act(async () => {
      await q.invalidateQueries({ queryKey: key, refetchType: 'none' });
    });
    expect(attempts[1]?.aborted).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(attempts).toHaveLength(2);
    expect(share.stop).not.toHaveBeenCalled();
    await act(async () => {
      q.setQueryData(key, grant);
    });
    expect(attempts).toHaveLength(3);
    await act(async () => {
      q.setQueryData(key, { screenConsentAt: null });
    });
    expect(attempts[2]?.aborted).toBe(true);
    expect(share.stop).toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });
    expect(attempts).toHaveLength(3);
    host.unmount();
    q.clear();
  });
});
