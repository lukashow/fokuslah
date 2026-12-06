import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ScreenBinding } from './browser-binding';
import { ScreenLease } from './screen-lease';
import { useShareControl } from './use-share-control';

let lease: ScreenLease, binding: ScreenBinding;
const requestFallback = vi.fn<() => Promise<boolean>>();
const source = { read: () => binding, requestFallback };
const owner = 'owner';
vi.mock('@/providers/auth-provider', () => ({ useAuthStore: () => 'owner' }));
vi.mock('@/stores/auth', () => ({
  getAuthStore: () => ({ getState: () => ({ session: { userId: 'owner' } }) }),
}));
vi.mock('./focus-screen-provider', () => ({
  useBinding: () => ({ source, binding }),
  useScreenLease: (owner: string, session: string | null) => ({
    lease,
    share: lease.for(owner, session),
  }),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  requestFallback.mockReset();
});
describe('AC-SCR-23/24: selecting the direct browser share', () => {
  it.each([
    ['NotAllowedError', true],
    ['AbortError', true],
    ['NotReadableError', false],
  ])(
    'keeps a retryable picker outcome without masking device problems: %s',
    async (name, neutral) => {
      lease = new ScreenLease();
      binding = { fallbackLease: crypto.randomUUID(), generation: 1 };
      const getDisplayMedia = vi
        .fn()
        .mockRejectedValue(new DOMException('synthetic', String(name)));
      vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });
      vi.stubGlobal('BroadcastChannel', undefined);
      const hook = renderHook(() => useShareControl(null, 'host', true));
      await act(async () => {
        await hook.result.current.pick();
      });
      expect(hook.result.current.notShared).toBe(neutral);
      expect(hook.result.current.failure).toBe(!neutral);
      expect(getDisplayMedia).toHaveBeenCalledOnce();
      expect(lease.for(owner, null)).toBeNull();
      hook.unmount();
    },
  );
  it('re-acquires a share after refresh when consent is already recorded', async () => {
    lease = new ScreenLease();
    binding = { generation: 0 };
    class Track extends EventTarget {
      readyState = 'live';
      stop = vi.fn(() => {
        this.readyState = 'ended';
      });
      getSettings = () => ({ displaySurface: 'monitor' });
    }
    const track = new Track(),
      stream = {
        getTracks: () => [track],
        getVideoTracks: () => [track],
        getAudioTracks: () => [],
      };
    let choose: ((result: typeof stream) => void) | undefined;
    const getDisplayMedia = vi.fn(
      () =>
        new Promise<typeof stream>((resolve) => {
          choose = resolve;
        }),
    );
    vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });
    vi.stubGlobal('BroadcastChannel', undefined);
    const hook = renderHook(() => useShareControl('active', 'host', true));
    let selecting: ReturnType<typeof hook.result.current.pick> | undefined;
    act(() => {
      selecting = hook.result.current.pick(async () => {
        binding = { ...binding, fallbackLease: 'lease-after-refresh' };
        return true;
      });
    });
    await act(async () => {
      choose?.(stream);
      await selecting;
    });
    expect(getDisplayMedia).toHaveBeenCalledOnce();
    expect(lease.for(owner, 'active')?.isLive() ?? false).toBe(true);
    expect(track.stop).not.toHaveBeenCalled();
    hook.unmount();
  });

  it('attaches an authorized share and keeps it during active lease and consent refresh', async () => {
    lease = new ScreenLease();
    binding = { fallbackLease: 'lease-a', generation: 10 };
    class Track extends EventTarget {
      readyState = 'live';
      stop = vi.fn(() => {
        this.readyState = 'ended';
      });
      getSettings = () => ({ displaySurface: 'monitor' });
    }
    const track = new Track(),
      stream = {
        getTracks: () => [track],
        getVideoTracks: () => [track],
        getAudioTracks: () => [],
      };
    let choose: ((result: typeof stream) => void) | undefined;
    const getDisplayMedia = vi.fn(
      () =>
        new Promise<typeof stream>((resolve) => {
          choose = resolve;
        }),
    );
    vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });
    vi.stubGlobal('BroadcastChannel', undefined);
    const hook = renderHook<
      ReturnType<typeof useShareControl>,
      { session: string | null; consent: boolean | undefined }
    >(
      ({ session, consent }: { session: string | null; consent: boolean | undefined }) =>
        useShareControl(session, 'host', consent),
      { initialProps: { session: null, consent: true } },
    );
    let selecting: ReturnType<typeof hook.result.current.pick> | undefined;
    act(() => {
      selecting = hook.result.current.pick();
    });
    expect(getDisplayMedia).toHaveBeenCalledOnce();
    // A generation bump is expected during the picker; the lease id is what authorizes.
    binding = { fallbackLease: 'lease-a', generation: 12 };
    hook.rerender({ session: null, consent: true });
    await act(async () => {
      choose?.(stream);
      await selecting;
    });
    expect(lease.for(owner, null)?.isLive() ?? false).toBe(true);
    expect(track.stop).not.toHaveBeenCalled();
    lease.transfer(owner, 'active');
    binding = { generation: 13 };
    let grant!: (value: boolean) => void;
    const granted = new Promise<boolean>((resolve) => {
      grant = resolve;
    });
    requestFallback.mockReturnValueOnce(granted);
    hook.rerender({ session: 'active', consent: true });
    hook.rerender({ session: 'active', consent: true });
    expect(requestFallback).toHaveBeenCalledTimes(1);
    expect(track.stop).not.toHaveBeenCalled();
    hook.rerender({ session: 'active', consent: undefined });
    await act(async () => {
      binding = { ...binding, fallbackLease: 'lease-2' };
      grant(true);
      await granted;
    });
    expect(hook.result.current.ready()).toBe(false);
    expect(lease.for(owner, 'active')?.isLive()).toBe(true);
    hook.rerender({ session: 'active', consent: true });
    expect(hook.result.current.ready()).toBe(true);
    hook.rerender({ session: 'active', consent: false });
    expect(lease.for(owner, 'active')).toBeNull();
    hook.unmount();
    expect(track.stop).toHaveBeenCalledOnce();
  });
});
