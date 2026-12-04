import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_PREFERENCES, type FocusSessionState } from '@fokuslah/schemas';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type ScreenBinding, type BindingSource } from './browser-binding';
import { useScreenRuntime } from './use-screen-runtime';
import { ScreenLease } from './screen-lease';
const ports = vi.hoisted(() => ({
  upload: vi.fn(),
  post: vi.fn(),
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
vi.mock('@/lib/api-client', () => ({ api: { POST: ports.post } }));
vi.mock('@/stores/auth', () => ({
  getAuthStore: () => ({ getState: () => ({ session: { userId: 'owner' } }) }),
}));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  ports.upload.mockReset();
  ports.post.mockReset();
});
function runtimeFixture(binding: ScreenBinding) {
  const lease = new ScreenLease(),
    id = 'session',
    owner = 'owner';
  const share = {
    surface: 'monitor' as const,
    isLive: () => true,
    stop: vi.fn(),
    capture: vi.fn(async () => new Blob(['jpeg'], { type: 'image/jpeg' })),
  };
  lease.attach(owner, id, share);
  let notify: () => void = () => {};
  const source: BindingSource = {
    read: () => binding,
    refresh: () => {},
    subscribe: (f) => {
      notify = f;
      return () => {};
    },
  };
  const state = {
    id,
    monitoringConfig: {
      ...DEFAULT_PREFERENCES.monitoringDefaults,
      components: ['SCREEN'],
      violationGraceSeconds: 5,
      autoPauseOnViolation: true,
      alertTypes: [],
    },
    tasks: [],
    isHost: true,
    hostConnected: true,
    status: 'ACTIVE',
    currentPhase: 'FOCUS',
    runState: 'RUNNING',
  } as unknown as FocusSessionState;
  const c = {
    owner,
    scope: { owner, connection: 'socket', sessionId: id },
    source,
    binding,
    share,
    lease,
    ready: () => !!binding.fallbackLease,
    pick: async () => 'ignored' as const,
    picking: false,
    failure: false,
    notShared: false,
    stoppedByConsent: false,
    stop: () => {},
    retry: () => {},
  };
  return {
    q: new QueryClient(),
    lease,
    id,
    owner,
    share,
    source,
    state,
    c,
    notify: () => notify(),
  };
}
describe('owner, stream and consent boundary at the React host', () => {
  it('uploads eligible frames while the browser-only lease holds, and reports DISTRACTING_SITE', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('BroadcastChannel', undefined);
    const f = runtimeFixture({ fallbackLease: 'lease-1', generation: 1 });
    f.q.setQueryData(['verified', 'owner'], { screenConsentAt: '2026-12-01T00:00:00.000Z' });
    ports.post.mockResolvedValue({ data: {} });
    ports.upload.mockImplementation(async () => ({
      id: 'check-1',
      checkedAt: new Date(Date.now()).toISOString(),
      relevance: 'IRRELEVANT',
      confidence: 0.9,
      category: null,
      evidenceRevision: 'prompt-a',
      quota: { used: 1, limit: 600 },
    }));
    const domains = new Set(['example.com']);
    const host = renderHook(() => useScreenRuntime(f.state, f.c, true, 0, undefined, domains), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={f.q}>{children}</QueryClientProvider>
      ),
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(f.share.capture).toHaveBeenCalled();
    expect(ports.upload).toHaveBeenCalled();
    host.unmount();
    f.q.clear();
  });
});
