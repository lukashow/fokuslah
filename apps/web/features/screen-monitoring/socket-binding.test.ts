import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebSocketClient } from '@/lib/realtime';
import { SocketBinding } from './socket-binding';

const owner = 'owner',
  connection = 'host';
const sessionId = '00000000-0000-4000-8000-000000000011';
const bindingId = '00000000-0000-4000-8000-000000000022';
const scope = { owner, connection, sessionId };
function fixture() {
  history.replaceState(null, '', '/en/focus/session/' + sessionId);
  const listeners = new Map<string, (v?: unknown, reply?: (value: unknown) => void) => void>();
  const emit = vi.fn().mockResolvedValue(true);
  let currentOwner = owner,
    share = false;
  const socket = {
    connected: true,
    id: connection,
    volatile: { emit, timeout: () => ({ emitWithAck: emit }) },
    on: (k: string, fn: (v?: unknown, reply?: (value: unknown) => void) => void) =>
      listeners.set(k, fn),
    off: (k: string) => listeners.delete(k),
  };
  const src = new SocketBinding(
    socket as unknown as WebSocketClient,
    () => currentOwner,
    () => share,
  );
  const stop = src.start();
  const status = (data: unknown) => listeners.get('screen:status')?.(data);
  const ready = { bindingId, readiness: 'READY', privacy: 'ELIGIBLE', generation: 1 };
  return {
    src,
    listeners,
    emit,
    socket,
    stop,
    status,
    ready,
    logout: () => {
      currentOwner = 'other';
    },
    share: (live = true) => {
      share = live;
      src.syncShare();
    },
  };
}
afterEach(() => {
  history.replaceState(null, '', '/');
  vi.useRealTimers();
});
describe('AC-SCR-08/10/11/15: private host socket binding', () => {
  it('never infers an unbound lease from MISSING, and releases an abandoned setup acknowledgement', async () => {
    const f = fixture();
    f.src.refresh(scope);
    await Promise.resolve();
    expect(f.src.read(scope).fallbackLease).toBeUndefined();
    let settle: ((value: unknown) => void) | undefined;
    f.emit.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settle = resolve;
        }),
    );
    const pending = f.src.requestFallback(scope);
    f.src.release(scope);
    settle?.({ leaseId: bindingId });
    await expect(pending).resolves.toBe(false);
    expect(f.emit).toHaveBeenCalledWith('screen:release', { bindingId });
    expect(f.src.read(scope).fallbackLease).toBeUndefined();
    f.stop();
  });
  it('requires an exact fresh challenge, never authorizes another host/owner, publishes presence without surface proof', async () => {
    const f = fixture(),
      first = f.src.watch(scope),
      second = f.src.watch(scope);
    expect(location.hash).toBe('');
    await Promise.resolve();
    const challenge = location.hash.slice('#fk-screen='.length);
    expect(f.emit.mock.calls).toEqual([['screen:pair', { challenge }]]);
    first();
    expect(location.hash).toBe('#fk-screen=' + challenge);
    f.status(f.ready);
    f.status({ ...f.ready, challenge: crypto.randomUUID() });
    expect(f.src.read(scope).readiness).toBe('MISSING');
    f.status({ ...f.ready, challenge });
    expect(location.hash).toBe('');
    expect(f.src.read(scope)).toEqual({
      bindingId,
      readiness: 'READY',
      privacy: 'ELIGIBLE',
      generation: 1,
    });
    f.share();
    f.share();
    expect(f.emit.mock.calls.slice(1)).toEqual([
      ['screen:share', { bindingId, live: false, sequence: 1 }],
      ['screen:share', { bindingId, live: true, sequence: 2 }],
    ]);
    expect(f.src.read({ ...scope, connection: 'other' }).readiness).toBe('MISSING');
    f.logout();
    expect(f.src.read(scope).readiness).toBe('MISSING');
    second();
    f.stop();
  });
  it('retries a dropped share update, ignores older acks, and attests the actual live track at request time', async () => {
    vi.useFakeTimers();
    const f = fixture(),
      requestId = crypto.randomUUID(),
      reply = vi.fn();
    f.src.refresh(scope);
    await Promise.resolve();
    f.status({ ...f.ready, challenge: location.hash.slice('#fk-screen='.length) });
    let dropped: ((ok: boolean) => void) | undefined;
    f.emit.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          dropped = resolve;
        }),
    );
    f.share();
    f.listeners.get('screen:track-request')?.({ bindingId, requestId }, reply);
    expect(reply).toHaveBeenLastCalledWith({ requestId, ok: true });
    f.emit.mockRejectedValueOnce(new Error('ack lost'));
    f.share(false);
    f.listeners.get('screen:track-request')?.({ bindingId, requestId }, reply);
    expect(reply).toHaveBeenLastCalledWith(null);
    await vi.advanceTimersByTimeAsync(500);
    dropped?.(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(
      f.emit.mock.calls.filter(([event]) => event === 'screen:share').map(([, value]) => value),
    ).toEqual([
      { bindingId, live: false, sequence: 1 },
      { bindingId, live: true, sequence: 2 },
      { bindingId, live: false, sequence: 3 },
      { bindingId, live: false, sequence: 4 },
    ]);
    f.share();
    f.listeners.get('screen:track-request')?.({ bindingId: crypto.randomUUID(), requestId }, reply);
    expect(reply).toHaveBeenLastCalledWith(null);
    f.logout();
    f.listeners.get('screen:track-request')?.({ bindingId, requestId }, reply);
    expect(reply).toHaveBeenLastCalledWith(null);
    f.stop();
  });
  it('expires one-time challenges and does not erase unrelated navigation or fragments', async () => {
    vi.useFakeTimers();
    const f = fixture();
    f.src.refresh(scope);
    await Promise.resolve();
    const challenge = location.hash.slice('#fk-screen='.length);
    vi.advanceTimersByTime(30001);
    expect(location.hash).toBe('');
    f.status({ ...f.ready, challenge });
    expect(f.src.read(scope).readiness).toBe('MISSING');
    history.replaceState(null, '', '#other');
    f.src.refresh(scope);
    expect(location.hash).toBe('#other');
    history.replaceState(null, '', '/en/settings/monitoring');
    f.src.refresh(scope);
    expect(f.emit).toHaveBeenCalledTimes(1);
    f.stop();
  });
  it.each(['eligible', 'disconnect', 'navigation', 'abort'])(
    'serializes a frame and grace probe without authorizing a stale waiter (%s)',
    async (condition) => {
      const f = fixture(),
        signal = new AbortController(),
        tabAt = '2026-12-01T12:00:00.000Z';
      f.src.refresh(scope);
      await Promise.resolve();
      f.status({ ...f.ready, challenge: location.hash.slice('#fk-screen='.length) });
      f.share();
      let resolveFirst: ((value: boolean) => void) | undefined;
      f.emit.mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            resolveFirst = resolve;
          }),
      );
      const frame = f.src.confirmSample(scope, 1, signal.signal);
      const tab = f.src.confirmSample(scope, 1, signal.signal, tabAt);
      expect(await f.src.confirmSample(scope, 1, signal.signal)).toBe(false);
      const sent = () =>
        f.emit.mock.calls.filter(([name]) => name === 'screen:sample').map(([, data]) => data);
      expect(sent()).toEqual([{ bindingId, sessionId, generation: 1 }]);
      if (condition === 'disconnect') f.listeners.get('disconnect')?.();
      if (condition === 'navigation') f.status({ ...f.ready, generation: 2 });
      if (condition === 'abort') signal.abort();
      resolveFirst?.(true);
      const allowed = condition === 'eligible';
      expect(await frame).toBe(allowed);
      expect(await tab).toBe(allowed);
      expect(sent().length).toBe(allowed ? 2 : 1);
      if (allowed) expect(sent()[1]).toEqual({ bindingId, sessionId, generation: 1, tabAt });
      f.stop();
    },
  );
  it('never publishes a late acknowledgement after deselection or navigation', async () => {
    const f = fixture(),
      off = f.src.watch(scope);
    off();
    await Promise.resolve();
    expect(location.hash).toBe('');
    f.src.refresh(scope);
    history.replaceState(null, '', '/en/calendar');
    await Promise.resolve();
    expect(location.hash).toBe('');
    f.stop();
  });
  it('drops excluded/unknown, stale status, malformed domains, other sessions, and events after disconnect', async () => {
    const f = fixture();
    f.src.refresh(scope);
    await Promise.resolve();
    f.status({ ...f.ready, challenge: location.hash.slice('#fk-screen='.length) });
    const receive = vi.fn(),
      off = f.src.subscribeTab(scope, receive);
    const signal = { domain: 'example.com', at: '2026-12-01T12:00:00.000Z', sessionId };
    const send = (extra: object = {}) =>
      f.listeners.get('extension:active-tab')?.({ ...signal, ...extra });
    send({ domain: 'example.com/secret' });
    send({ sessionId: bindingId });
    send();
    expect(receive).toHaveBeenCalledExactlyOnceWith({
      domain: 'example.com',
      at: Date.parse(signal.at),
      generation: 1,
    });
    f.status({ ...f.ready, privacy: 'EXCLUDED', generation: 2 });
    f.status(f.ready);
    send();
    f.status({ ...f.ready, privacy: 'UNKNOWN', generation: 3 });
    send();
    f.listeners.get('disconnect')?.();
    f.status(f.ready);
    send();
    expect(receive).toHaveBeenCalledTimes(1);
    expect(f.src.read(scope).readiness).toBe('MISSING');
    off();
    f.stop();
  });
});
