import { describe, expect, it, vi } from 'vitest';
import { liveContext, type ContextPort } from '../src/shared/monitoring/live-context';

const request = {
  requestId: crypto.randomUUID(),
  bindingId: crypto.randomUUID(),
  sessionId: crypto.randomUUID(),
  generation: 5,
};
function fixture() {
  let live = true,
    privateSite = false,
    times = 0;
  const title = vi.fn(() => 'Explore GitHub');
  const p: ContextPort = {
    webOrigin: 'https://focus.example.org',
    current: (r) => live && r.generation === 5,
    frame: vi.fn(async () => ({
      win: { id: 1, focused: true, incognito: false },
      tab: {
        id: 2,
        windowId: 1,
        status: 'complete',
        discarded: false,
        incognito: false,
        active: true,
        url: 'https://github.com/explore',
        get title() {
          return title();
        },
      },
    })),
    isPrivate: () => privateSite,
    consume: async () =>
      times++ === 0
        ? {
            tabId: 2,
            origin: 'https://github.com',
            handle: crypto.randomUUID(),
            current: () => live,
          }
        : null,
  };
  return {
    p,
    title,
    revoke: () => {
      live = false;
    },
    private: () => {
      privateSite = true;
    },
  };
}
describe('AC-SCR-15 one active live demand', () => {
  it('a fixture with independent single-use proof returns only literal redacted fields once', async () => {
    const f = fixture();
    expect(await liveContext(request, f.p)).toEqual({
      requestId: request.requestId,
      proof: expect.stringMatching(/^[a-f0-9]{64}$/),
      context: {
        domain: 'github.com',
        routeTemplate: '/explore',
        pageType: 'discovery',
        title: 'Explore GitHub',
      },
    });
    expect(await liveContext(request, f.p)).toBeNull();
    expect(f.title).toHaveBeenCalledTimes(1);
  });
  it('no production adapter means no tab read; a private tab, revoked or stale grant never reads its title', async () => {
    const f = fixture();
    expect(await liveContext(request, { ...f.p, consume: undefined })).toBeNull();
    expect(await liveContext({ ...request, generation: 4 }, f.p)).toBeNull();
    expect(f.p.frame).not.toHaveBeenCalled();
    f.private();
    expect(await liveContext(request, f.p)).toBeNull();
    f.revoke();
    expect(await liveContext(request, f.p)).toBeNull();
    expect(f.title).not.toHaveBeenCalled();
  });
  it('navigation during the active-tab lookup invalidates even a legitimate proof', async () => {
    const f = fixture();
    const frame = f.p.frame;
    f.p.frame = async () => {
      const value = await frame();
      f.revoke();
      return value;
    };
    expect(await liveContext(request, f.p)).toBeNull();
    expect(f.title).not.toHaveBeenCalled();
  });
});
