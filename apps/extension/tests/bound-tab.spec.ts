import { describe, it, expect, vi, afterEach } from 'vitest';
import { createBoundTab, type ScreenPort } from '../src/shared/monitoring/bound-tab';
import type { TabObservation } from '../src/shared/monitoring/page-eligibility';
const device = crypto.randomUUID(),
  challenge = crypto.randomUUID(),
  bindingId = crypto.randomUUID(),
  sessionId = crypto.randomUUID();
const origin = 'https://focus.example.org',
  original: TabObservation = {
    id: 1,
    windowId: 3,
    active: true,
    discarded: false,
    incognito: false,
    status: 'complete',
    url: origin + '/en/focus#fk-screen=' + challenge,
  };
const win = { id: 3, focused: true, incognito: false };
function env() {
  let id: string | null = device,
    tab = { ...original },
    privateDomain = false,
    readiness: 'READY' | 'ERROR' | 'PERMISSION' = 'READY';
  const events: { key: string; body: Record<string, unknown> }[] = [];
  const port: ScreenPort = {
    webOrigin: origin,
    identity: () => id,
    isHostTab: async (id) => id === 1,
    frame: async () => ({ tab, win }),
    readiness: async () => readiness,
    isPrivate: () => privateDomain,
    send: (key, body) => {
      events.push({ key, body });
    },
    clearNudges: vi.fn(),
    now: Date.now,
  };
  return {
    screen: createBoundTab(port),
    port,
    events,
    tab: (next: Partial<TabObservation>) => {
      tab = { ...tab, ...next };
    },
    private: (on: boolean) => {
      privateDomain = on;
    },
    out: () => {
      id = null;
    },
    ready: (r: typeof readiness) => {
      readiness = r;
    },
  };
}
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};
afterEach(() => vi.useRealTimers());
describe('M7-04 bound extension transport', () => {
  it('requires registered device + current host challenge; domain cannot precede the consented focus grant', async () => {
    const h = env();
    h.screen.connect();
    await settle();
    expect(h.events).toContainEqual({ key: 'extension:presence', body: { deviceId: device } });
    expect(h.events).toContainEqual({
      key: 'extension:pair',
      body: { deviceId: device, challenge },
    });
    h.screen.bound({ bindingId, challenge: crypto.randomUUID() });
    h.screen.observe({ bindingId, sessionId });
    await settle();
    expect(h.events.some((e) => e.key === 'extension:privacy')).toBe(false);
    h.screen.bound({ bindingId, challenge });
    await settle();
    expect(h.events.at(-1)?.body).toMatchObject({ readiness: 'READY', privacy: 'ELIGIBLE' });
    h.tab({ id: 2, url: 'https://github.com/explore' });
    await h.screen.refresh();
    expect(h.events.some((e) => e.key === 'extension:active-tab')).toBe(false);
    h.screen.observe({ bindingId, sessionId });
    await settle();
    expect(h.events.at(-1)).toEqual({
      key: 'extension:active-tab',
      body: { domain: 'github.com', at: expect.any(String), sessionId },
    });
    h.screen.observe({ bindingId, sessionId: null });
    await settle();
    h.events.length = 0;
    await h.screen.refresh();
    expect(h.events.every((e) => e.key === 'extension:privacy')).toBe(true);
  });
  it('invalidates pending observations immediately, excludes user-private and unsafe pages without identity', async () => {
    const h = env();
    await h.screen.refresh();
    h.screen.bound({ bindingId, challenge });
    await settle();
    h.screen.observe({ bindingId, sessionId });
    await settle();
    h.events.length = 0;
    h.private(true);
    h.tab({ id: 2, url: 'https://github.com/explore' });
    const checking = h.screen.refresh();
    expect(h.events.at(-1)?.body).toMatchObject({ privacy: 'UNKNOWN' });
    await checking;
    expect(h.events.at(-1)?.body).toMatchObject({ privacy: 'EXCLUDED' });
    h.private(false);
    h.tab({ url: 'https://www.youtube.com/watch?v=abcdefghijk' });
    await h.screen.refresh();
    expect(h.events.at(-1)?.body).toMatchObject({ privacy: 'UNKNOWN' });
    h.tab({ url: 'https://bank.example.com/login?/secret' });
    await h.screen.refresh();
    expect(h.events.at(-1)?.body).toMatchObject({ privacy: 'EXCLUDED' });
    expect(JSON.stringify(h.events)).not.toMatch(/github|youtube|secret|bank|domain|title/i);
    h.screen.focusChanged(-1);
    expect(h.events.at(-1)?.body).toMatchObject({ privacy: 'UNKNOWN' });
  });
  it('publishes permission/rules health and releases a closed host; ignores late observer commands', async () => {
    const h = env();
    await h.screen.refresh();
    h.screen.bound({ bindingId, challenge });
    await settle();
    h.ready('PERMISSION');
    const request = { requestId: crypto.randomUUID(), bindingId };
    expect(await h.screen.verifyReady(request)).toBeNull();
    h.ready('READY');
    expect(await h.screen.verifyReady(request)).toEqual({ requestId: request.requestId, ok: true });
    h.ready('PERMISSION');
    await h.screen.refresh();
    expect(h.events.at(-1)?.body.readiness).toBe('PERMISSION');
    h.ready('ERROR');
    await h.screen.refresh();
    expect(h.events.at(-1)?.body.readiness).toBe('ERROR');
    h.screen.removed(1);
    expect(h.events.at(-1)).toEqual({ key: 'screen:release', body: { bindingId } });
    h.out();
    h.events.length = 0;
    h.screen.observe({ bindingId, sessionId });
    await h.screen.refresh();
    expect(h.events).toEqual([]);
  });
  it('does not emit or replay a rate-limited domain after private navigation', async () => {
    vi.useFakeTimers();
    const h = env();
    await h.screen.refresh();
    h.screen.bound({ challenge, bindingId });
    await settle();
    h.screen.observe({ bindingId, sessionId });
    await settle();
    h.events.length = 0;
    h.tab({ id: 2, url: 'https://github.com/explore' });
    await h.screen.refresh();
    h.private(true);
    await h.screen.refresh();
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.events.some((e) => e.key === 'extension:active-tab')).toBe(false);
  });
  it('checks the current tab at the sampling boundary even when a navigation event was lost', async () => {
    const h = env();
    await h.screen.refresh();
    h.screen.bound({ challenge, bindingId });
    await settle();
    h.screen.observe({ bindingId, sessionId });
    await settle();
    const last = h.events.filter((e) => e.key === 'extension:privacy').at(-1);
    const request = {
      requestId: crypto.randomUUID(),
      bindingId,
      sessionId,
      generation: last?.body.generation,
    };
    expect(await h.screen.verifyPrivacy(request)).toEqual({
      requestId: request.requestId,
      ok: true,
    });
    h.tab({ url: 'https://github.com/login?token=no-page-identity' });
    expect(await h.screen.verifyPrivacy({ ...request, requestId: crypto.randomUUID() })).toBeNull();
    expect(h.events.at(-1)?.body).toMatchObject({ privacy: 'EXCLUDED' });
    expect(JSON.stringify(h.events.at(-1))).not.toContain('no-page-identity');
  });
  it('does not confirm an earlier distracting domain when the focused tab silently moved to another eligible site', async () => {
    const h = env();
    await h.screen.refresh();
    h.screen.bound({ challenge, bindingId });
    await settle();
    h.tab({ id: 2, url: 'https://github.com/explore' });
    h.screen.observe({ bindingId, sessionId });
    await settle();
    const generation = h.events.filter((e) => e.key === 'extension:privacy').at(-1)
      ?.body.generation;
    h.tab({ url: 'https://stackoverflow.com/questions' });
    expect(
      await h.screen.verifyPrivacy({
        requestId: crypto.randomUUID(),
        bindingId,
        sessionId,
        generation,
      }),
    ).toBeNull();
    expect(h.events.at(-1)?.body).toMatchObject({ privacy: 'UNKNOWN' });
  });
  it('requires the exact last emitted domain receipt in this generation, not its predecessor or a queued update', async () => {
    vi.useFakeTimers();
    const h = env();
    await h.screen.refresh();
    h.screen.bound({ challenge, bindingId });
    await settle();
    h.tab({ id: 2, url: 'https://github.com/explore' });
    h.screen.observe({ bindingId, sessionId });
    await settle();
    const at = () => h.events.filter((e) => e.key === 'extension:active-tab').at(-1)?.body.at;
    const verify = (tabAt: unknown) =>
      h.screen.verifyPrivacy({
        requestId: crypto.randomUUID(),
        bindingId,
        sessionId,
        generation: h.events.filter((e) => e.key === 'extension:privacy').at(-1)?.body.generation,
        tabAt,
      });
    const first = at();
    expect(await verify(first)).toMatchObject({ ok: true });
    h.tab({ url: 'https://stackoverflow.com/questions' });
    await h.screen.refresh();
    expect(await verify(first)).toBeNull(); // new eligibility, but the rate-limited event was not sent
    await vi.advanceTimersByTimeAsync(500);
    const second = at();
    expect(second).not.toBe(first);
    expect(await verify(first)).toBeNull();
    expect(await verify(second)).toMatchObject({ ok: true });
    h.tab({ url: 'https://github.com/explore' });
    expect(await verify(second)).toBeNull(); // missed tab event
  });
});
