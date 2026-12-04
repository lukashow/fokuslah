import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebSocketClient } from '@/lib/realtime';
import { SocketBinding } from './socket-binding';

const owner = 'owner',
  connection = 'host';
const sessionId = '00000000-0000-4000-8000-000000000011';
const leaseId = '00000000-0000-4000-8000-000000000022';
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
  const track = (raw: unknown, reply: (value: unknown) => void) =>
    listeners.get('screen:track-request')?.(raw, reply);
  return {
    src,
    listeners,
    emit,
    socket,
    stop,
    track,
    logout: () => {
      currentOwner = 'other';
    },
    share: (live = true) => {
      share = live;
    },
  };
}
afterEach(() => {
  history.replaceState(null, '', '/');
  vi.useRealTimers();
});
describe('AC-SCR-24 (web): browser-only lease channel', () => {
  it('grants a lease only for the exact host scope and releases an abandoned acknowledgement', async () => {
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
    await Promise.resolve();
    f.src.refresh(scope); // still same scope, lease in flight
    settle?.({ leaseId });
    expect(await pending).toBe(true);
    expect(f.src.read(scope).fallbackLease).toBe(leaseId);
    // Deselect: the lease is released back to the server.
    f.src.release(scope);
    expect(f.emit).toHaveBeenCalledWith('screen:release', { bindingId: leaseId });
    expect(f.src.read(scope).fallbackLease).toBeUndefined();
    f.stop();
  });

  it('attests the live track only while this socket is the sharing host', async () => {
    const f = fixture();
    f.src.refresh(scope);
    f.share(true);
    let reply: ((value: unknown) => void) | undefined;
    const answered = new Promise((resolve) => {
      reply = resolve;
    });
    f.track({ requestId: 'r1' }, (v) => reply?.(v));
    expect(await answered).toEqual({ requestId: 'r1', ok: true });
    // Owner changed: no attestation.
    f.logout();
    let refused: ((value: unknown) => void) | undefined;
    const denied = new Promise((resolve) => {
      refused = resolve;
    });
    f.track({ requestId: 'r2' }, (v) => refused?.(v));
    expect(await denied).toBeNull();
    f.stop();
  });

  it('drops events after disconnect and ends the lease with the session', async () => {
    const f = fixture();
    f.src.refresh(scope);
    f.emit.mockResolvedValueOnce({ leaseId });
    expect(await f.src.requestFallback(scope)).toBe(true);
    f.listeners.get('session:ended')?.({ sessionId });
    expect(f.src.read(scope).fallbackLease).toBeUndefined();
    expect(f.emit).toHaveBeenCalledWith('screen:release', { bindingId: leaseId });
    f.stop();
  });
});
