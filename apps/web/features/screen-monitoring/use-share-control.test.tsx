import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ScreenBinding } from './browser-binding';
import { ScreenLease } from './screen-lease';
import { useShareControl } from './use-share-control';

let lease: ScreenLease, binding: ScreenBinding;
const owner = 'owner';
vi.mock('@/providers/auth-provider', () => ({ useAuthStore: () => 'owner' }));
vi.mock('@/stores/auth', () => ({
  getAuthStore: () => ({ getState: () => ({ session: { userId: 'owner' } }) }),
}));
vi.mock('./focus-screen-provider', () => ({
  useBinding: () => ({ source: { read: () => binding }, binding }),
  useScreenLease: () => ({ lease, share: lease.for('owner', null) }),
}));
afterEach(() => vi.unstubAllGlobals());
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
  it('attaches the live share while the same lease holds, and drops it when the lease is replaced', async () => {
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
    const hook = renderHook(() => useShareControl(null, 'host', true));
    let selecting: Promise<void> | undefined;
    act(() => {
      selecting = hook.result.current.pick();
    });
    expect(getDisplayMedia).toHaveBeenCalledOnce();
    // A generation bump is expected during the picker; the lease id is what authorizes.
    binding = { fallbackLease: 'lease-a', generation: 12 };
    hook.rerender();
    await act(async () => {
      choose?.(stream);
      await selecting;
    });
    expect(lease.for(owner, null)?.isLive() ?? false).toBe(true);
    expect(track.stop).not.toHaveBeenCalled();
    // A lost lease (host socket invalidated) drops the acquired share: no
    // dispatch can continue without server-acknowledged authorization.
    binding = { generation: 13 };
    hook.rerender();
    await act(async () => {
      await Promise.resolve();
    });
    expect(hook.result.current.ready()).toBe(false);
    expect(lease.for(owner, null)).toBeNull();
    hook.unmount();
    expect(track.stop).toHaveBeenCalledOnce();
  });
});
