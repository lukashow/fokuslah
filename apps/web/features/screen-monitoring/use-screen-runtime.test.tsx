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
describe('owner, stream and consent boundary at the React host', () => {
  it('drives DISTRACTING_SITE through normal grace without frames on a rejected preflight; suppression never resumes the timer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('BroadcastChannel', undefined);
    const q = new QueryClient(),
      lease = new ScreenLease(),
      id = 'session',
      owner = 'owner';
    const share = {
      surface: 'window',
      isLive: () => true,
      stop: vi.fn(),
      capture: vi.fn(async () => new Blob(['jpeg'], { type: 'image/jpeg' })),
    };
    lease.attach(owner, id, share);
    let binding: ScreenBinding = { readiness: 'READY', privacy: 'ELIGIBLE', generation: 1 };
    let notify: () => void = () => {},
      tab: Parameters<NonNullable<BindingSource['subscribeTab']>>[1] = () => {};
    const confirmSample = vi.fn(async () => false);
    const source: BindingSource = {
      read: () => binding,
      refresh: () => {},
      confirmSample,
      subscribe: (f) => {
        notify = f;
        return () => {};
      },
      subscribeTab: (_scope, f) => {
        tab = f;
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
      ready: () => binding.readiness === 'READY',
      pick: async () => {},
      picking: false,
      failure: false,
      notShared: false,
      stoppedByConsent: false,
      stop: () => {},
      retry: () => {},
    };
    q.setQueryData(['verified', owner], { screenConsentAt: '2026-12-01T00:00:00.000Z' });
    ports.post.mockResolvedValue({ data: {} });
    ports.upload.mockImplementation(async () => new Promise(() => {}));
    const domains = new Set(['example.com']);
    const host = renderHook(() => useScreenRuntime(state, c, true, 0, undefined, domains), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={q}>{children}</QueryClientProvider>
      ),
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(host.result.current.status?.status).toBe('SUPPRESSED');
    expect(share.capture).not.toHaveBeenCalled();
    expect(ports.upload).not.toHaveBeenCalled();
    await act(async () => {
      tab({ domain: 'example.com', at: Date.now(), generation: 1 });
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(ports.post).not.toHaveBeenCalled();
    confirmSample.mockResolvedValue(true);
    const targetAt = Date.now();
    await act(async () => {
      binding = { ...binding, generation: 2 };
      notify();
      tab({ domain: 'example.com', at: Date.now(), generation: 1 });
      tab({ domain: 'example.com', at: targetAt, generation: 2 });
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(ports.post).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1001);
    });
    expect(confirmSample).toHaveBeenCalledWith(
      c.scope,
      2,
      expect.any(AbortSignal),
      new Date(targetAt).toISOString(),
    );
    expect(ports.post.mock.calls.map(([path]) => path)).toEqual([
      '/focus-sessions/{id}/distractions',
      '/focus-sessions/{id}/auto-pause',
    ]);
    expect(ports.post.mock.calls[0]?.[1].body.events[0]).toMatchObject({
      source: 'DISTRACTING_SITE',
    });
    expect(JSON.stringify(ports.post.mock.calls)).not.toContain('example.com');
    await act(async () => {
      binding = { ...binding, privacy: 'EXCLUDED', generation: 3 };
      notify();
      await vi.advanceTimersByTimeAsync(60000);
    });
    expect(ports.post.mock.calls.at(-1)?.[1].body.events[0]).toMatchObject({
      endReason: 'SESSION_PAUSED',
    });
    expect(ports.post.mock.calls.map(([p]) => p)).not.toContain('/focus-sessions/{id}/auto-resume');
    // A dropped exclusion notification leaves an apparently healthy socket. The
    // independent probe at the grace boundary must still reject the old domain.
    const before = ports.post.mock.calls.length;
    confirmSample.mockResolvedValue(true);
    await act(async () => {
      binding = { ...binding, privacy: 'ELIGIBLE', generation: 4 };
      notify();
      tab({ domain: 'example.com', at: Date.now(), generation: 4 });
      await Promise.resolve();
      confirmSample.mockResolvedValue(false);
      await vi.advanceTimersByTimeAsync(7000);
    });
    expect(ports.post).toHaveBeenCalledTimes(before);
    expect(host.result.current.status?.status).toBe('SUPPRESSED');
    host.unmount();
    q.clear();
  });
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
      confirmSample: async () => true,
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
      notShared: false,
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
    let catalog = [{ type: 'KEYWORD', value: 'old' }];
    const host = renderHook(
      () => useScreenRuntime(state, c, true, 0, undefined, undefined, catalog),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={q}>{children}</QueryClientProvider>
        ),
      },
    );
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
    catalog = [{ type: 'KEYWORD', value: 'new' }];
    host.rerender();
    expect(attempts[2]?.aborted).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(attempts).toHaveLength(4);
    await act(async () => lease.toggleChecks(owner, id));
    expect(attempts[3]?.aborted).toBe(true);
    const samples = share.capture.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120000);
    });
    expect(attempts).toHaveLength(4);
    expect(share.capture).toHaveBeenCalledTimes(samples);
    expect(share.stop).not.toHaveBeenCalled();
    await act(async () => lease.toggleChecks(owner, id));
    expect(attempts).toHaveLength(5);
    await act(async () => {
      q.setQueryData(key, { screenConsentAt: null });
    });
    expect(attempts[4]?.aborted).toBe(true);
    expect(share.stop).toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });
    expect(attempts).toHaveLength(5);
    host.unmount();
    q.clear();
  });
});
