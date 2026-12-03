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
describe('AC-SCR-10: selecting the native share', () => {
  it.each([
    ['NotAllowedError', true],
    ['AbortError', true],
    ['NotReadableError', false],
  ])(
    'keeps a retryable picker outcome without masking device problems: %s',
    async (name, neutral) => {
      lease = new ScreenLease();
      binding = {
        bindingId: crypto.randomUUID(),
        readiness: 'READY',
        privacy: 'ELIGIBLE',
        generation: 1,
      };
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
  it.each([false, true])(
    'tolerates picker blur/document changes but not replacement of the paired installation (%s)',
    async (replace) => {
      lease = new ScreenLease();
      binding = {
        bindingId: crypto.randomUUID(),
        readiness: 'READY',
        privacy: 'ELIGIBLE',
        generation: 10,
      };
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
      // The OS picker takes focus; the bound extension temporarily cannot classify its active page.
      binding = { ...binding, privacy: 'UNKNOWN', generation: 11 };
      hook.rerender();
      binding = {
        ...binding,
        generation: 12,
        ...(replace ? { bindingId: crypto.randomUUID() } : {}),
        privacy: 'ELIGIBLE',
      };
      hook.rerender();
      await act(async () => {
        choose?.(stream);
        await selecting;
      });
      expect(lease.for(owner, null)?.isLive() ?? false).toBe(!replace);
      expect(track.stop).toHaveBeenCalledTimes(replace ? 1 : 0);
      hook.unmount();
      expect(track.stop).toHaveBeenCalledOnce();
    },
  );
});
