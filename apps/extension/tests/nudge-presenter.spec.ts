import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createNudgePresenter } from '../src/shared/nudge/presenter';
import { showNudge } from '../src/shared/nudge/banner';

const b = vi.hoisted(() => {
  function event() {
    const listeners = new Set<(...args: unknown[]) => void>();
    return {
      addListener: (fn: (...args: unknown[]) => void) => listeners.add(fn),
      removeListener: (fn: (...args: unknown[]) => void) => listeners.delete(fn),
      emit: (...args: unknown[]) => [...listeners].forEach((fn) => fn(...args)),
      reset: () => listeners.clear(),
      size: () => listeners.size,
    };
  }
  const hooks = Array.from({ length: 9 }, event);
  const [activate, update, remove, focus, revoke, connect, navigate, spa, hash] = hooks;
  return {
    hooks,
    event,
    api: {
      tabs: { onActivated: activate!, onUpdated: update!, onRemoved: remove!, query: vi.fn() },
      windows: { onFocusChanged: focus! },
      permissions: { onRemoved: revoke!, contains: vi.fn() },
      runtime: { id: 'extension-id', onConnect: connect! },
      webNavigation: {
        getFrame: vi.fn(),
        onBeforeNavigate: navigate!,
        onHistoryStateUpdated: spa!,
        onReferenceFragmentUpdated: hash!,
      },
      scripting: { executeScript: vi.fn() },
      i18n: {
        getMessage: (key: string) => (key === 'nudgeDismiss' ? 'Dismiss' : 'Return to focus'),
      },
    },
  };
});
vi.mock('wxt/browser', () => ({ browser: b.api }));
const api = b.api;
const episode = {
  episodeId: 'first',
  tabId: 3,
  documentId: 'doc',
  url: 'https://approved.example/study',
};
const tab = {
  id: 3,
  active: true,
  discarded: false,
  incognito: false,
  status: 'complete',
  url: episode.url,
};
const frame = {
  documentId: 'doc',
  url: episode.url,
  frameType: 'outermost_frame',
  errorOccurred: false,
  documentLifecycle: 'active',
};
beforeEach(() => {
  vi.unstubAllEnvs();
  b.hooks.forEach((e) => e.reset());
  vi.resetAllMocks();
  api.permissions.contains.mockResolvedValue(true);
  api.tabs.query.mockResolvedValue([tab]);
  api.webNavigation.getFrame.mockResolvedValue(frame);
});
function port(name: string, doc = 'doc') {
  return {
    name,
    sender: { id: 'extension-id', tab, frameId: 0, documentId: doc, url: episode.url },
    disconnect: vi.fn(),
    postMessage: vi.fn(),
    onDisconnect: b.event(),
  };
}
describe('AC-ENF-11 opt-in is checked before injection into a specific live document', () => {
  it('account revocation denies injection even with a positively matched episode and browser grants', async () => {
    const p = createNudgePresenter(() => false);
    expect(await p.present(episode, () => true)).toBe(false);
    expect(api.permissions.contains).not.toHaveBeenCalled();
    expect(api.scripting.executeScript).not.toHaveBeenCalled();
  });
  it('denies absent confirmation, permission, active top frame, private certainty or current document', async () => {
    const p = createNudgePresenter(() => true);
    expect(await p.present(episode, () => false)).toBe(false);
    expect(api.permissions.contains).not.toHaveBeenCalled();
    api.permissions.contains.mockResolvedValueOnce(false);
    expect(await p.present(episode, () => true)).toBe(false);
    expect(api.tabs.query).not.toHaveBeenCalled();
    for (const bad of [
      { id: 9 },
      { active: false },
      { discarded: true },
      { discarded: undefined },
      { status: 'loading' },
      { incognito: true },
      { incognito: undefined },
      { url: 'https://private.example' },
    ]) {
      api.tabs.query.mockResolvedValueOnce([{ ...tab, ...bad }]);
      expect(await p.present(episode, () => true)).toBe(false);
    }
    for (const bad of [
      { documentId: 'replaced' },
      { frameType: 'sub_frame' },
      { documentLifecycle: 'prerender' },
      { errorOccurred: true },
      { url: episode.url + '/login' },
    ]) {
      api.webNavigation.getFrame.mockResolvedValueOnce({ ...frame, ...bad });
      expect(await p.present(episode, () => true)).toBe(false);
    }
    expect(api.scripting.executeScript).not.toHaveBeenCalled();
  });
  it('only Firefox can replace absent Chromium lifecycle fields with an exact current-document lookup', async () => {
    const p = createNudgePresenter(() => true);
    const gecko = {
      ...frame,
      documentLifecycle: undefined,
      frameType: undefined,
      parentFrameId: -1,
    };
    api.webNavigation.getFrame.mockResolvedValue(gecko);
    vi.stubEnv('BROWSER', 'chrome');
    expect(await p.present(episode, () => true)).toBe(false);
    vi.stubEnv('BROWSER', 'firefox');
    for (const bad of [
      null,
      { ...gecko, parentFrameId: 0 },
      { ...gecko, documentId: 'old' },
      { ...gecko, url: episode.url + '/login' },
      { ...gecko, frameType: 'sub_frame' },
      { ...gecko, documentLifecycle: 'cached' },
      { ...gecko, errorOccurred: true },
    ]) {
      api.webNavigation.getFrame.mockResolvedValueOnce(gecko).mockResolvedValueOnce(bad);
      expect(await p.present(episode, () => true)).toBe(false);
    }
    expect(api.scripting.executeScript).not.toHaveBeenCalled();
    expect(await p.present(episode, () => true)).toBe(true);
    expect(api.webNavigation.getFrame).toHaveBeenLastCalledWith({
      tabId: episode.tabId,
      frameId: 0,
      documentId: episode.documentId,
    });
    expect(api.scripting.executeScript.mock.calls[0]?.[0].target).toEqual({
      tabId: episode.tabId,
      documentIds: [episode.documentId],
    });
  });
  it('a navigation or grant removal during async checking aborts before executeScript', async () => {
    const p = createNudgePresenter(() => true);
    for (const invalidate of [
      () => api.permissions.onRemoved.emit({ permissions: ['scripting'] }),
      () => api.tabs.onUpdated.emit(3, { status: 'loading' }),
      () => p.clear(),
    ]) {
      api.webNavigation.getFrame.mockImplementationOnce(async () => {
        invalidate();
        return frame;
      });
      expect(await p.present(episode, () => true)).toBe(false);
    }
    expect(api.scripting.executeScript).not.toHaveBeenCalled();
  });
  it('binds the isolated message port to one actual document; only fixed copy enters the page', async () => {
    const p = createNudgePresenter(() => true);
    expect(await p.present(episode, () => true)).toBe(true);
    const injection = api.scripting.executeScript.mock.calls[0]?.[0];
    expect(injection).toEqual({
      target: { tabId: 3, documentIds: ['doc'] },
      args: [expect.stringMatching(/^fokuslah:nudge:/)],
      func: showNudge,
    });
    const fake = port(injection.args[0], 'old-doc');
    api.runtime.onConnect.emit(fake);
    expect(fake.disconnect).toHaveBeenCalledOnce();
    expect(fake.postMessage).not.toHaveBeenCalled();
    const valid = port(injection.args[0]);
    api.runtime.onConnect.emit(valid);
    expect(valid.postMessage).toHaveBeenCalledWith(['Return to focus', 'Dismiss']);
    api.tabs.onRemoved.emit(73);
    api.tabs.onUpdated.emit(73, { status: 'loading' });
    expect(valid.disconnect).not.toHaveBeenCalled();
    // Dismissing via the isolated script closes the port. A duplicate signal cannot recreate it.
    valid.onDisconnect.emit();
    expect(api.runtime.onConnect.size()).toBe(0);
    expect(await p.present(episode, () => true)).toBe(false);
    expect(api.scripting.executeScript).toHaveBeenCalledOnce();
  });
  it('removes presentation/listeners on navigation, revocation, disconnect or end', async () => {
    const p = createNudgePresenter(() => true);
    const actions = [
      () => api.webNavigation.onBeforeNavigate.emit({ tabId: 3, frameId: 0 }),
      () => api.webNavigation.onHistoryStateUpdated.emit({ tabId: 3, frameId: 0 }),
      () => api.webNavigation.onReferenceFragmentUpdated.emit({ tabId: 3, frameId: 0 }),
      () => api.permissions.onRemoved.emit({}),
      () => p.clear(),
    ];
    for (const [i, clear] of actions.entries()) {
      expect(await p.present({ ...episode, episodeId: String(i) }, () => true)).toBe(true);
      const args = api.scripting.executeScript.mock.calls[i]?.[0].args;
      const valid = port(args[0]);
      api.runtime.onConnect.emit(valid);
      clear();
      expect(valid.disconnect).toHaveBeenCalledOnce();
      expect(api.runtime.onConnect.size()).toBe(0);
      expect(api.webNavigation.onBeforeNavigate.size()).toBe(0);
    }
  });
});
