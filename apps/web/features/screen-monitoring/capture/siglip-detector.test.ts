import { afterEach, expect, it, vi } from 'vitest';
import { createSiglipDetector } from './siglip-detector';
afterEach(() => vi.useRealTimers());
function setup(capture = vi.fn(async (): Promise<Blob | undefined> => new Blob())) {
  vi.useFakeTimers();
  const worker = {
    onmessage: null as ((e: { data: string }) => void) | null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
  };
  const scope = new AbortController(),
    notify = vi.fn();
  createSiglipDetector(capture, () => worker as unknown as Worker).watch(scope.signal, notify);
  return { worker, scope, notify, capture, emit: (data: string) => worker.onmessage?.({ data }) };
}
it('does not sample during cold load; skips backlog and purges on abort', async () => {
  const h = setup();
  expect(h.capture).not.toHaveBeenCalled();
  h.emit('LOADED');
  await vi.advanceTimersByTimeAsync(1);
  expect(h.capture).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(4000);
  expect(h.capture).toHaveBeenCalledTimes(1);
  h.emit('READY');
  expect(h.notify).toHaveBeenCalledWith('READY');
  h.scope.abort();
  h.emit('CHANGE');
  await vi.runAllTimersAsync();
  expect(h.worker.terminate).toHaveBeenCalledOnce();
  expect(h.notify).toHaveBeenCalledTimes(1);
});
it('restores liveness before reporting a semantic shift after throttling', async () => {
  const h = setup();
  h.emit('LOADED');
  await vi.advanceTimersByTimeAsync(1);
  h.emit('CHANGE');
  expect(h.notify.mock.calls).toEqual([['READY'], ['CHANGE']]);
  h.scope.abort();
});
it.each(['UNAVAILABLE', 'hang'])('terminates on %s and leaves only heartbeat', async (failure) => {
  const h = setup();
  if (failure === 'hang') await vi.runAllTimersAsync();
  else h.emit(failure);
  expect(h.notify.mock.calls).toEqual([['UNAVAILABLE']]);
  expect(h.worker.terminate).toHaveBeenCalledOnce();
  expect(h.capture).not.toHaveBeenCalled();
});
it('never transfers a late sample after eligibility is lost', async () => {
  let finish: (value: Blob) => void = () => {};
  const h = setup(
    vi.fn(
      () =>
        new Promise<Blob>((resolve) => {
          finish = resolve;
        }),
    ),
  );
  h.emit('LOADED');
  await vi.advanceTimersByTimeAsync(1);
  h.scope.abort();
  finish(new Blob());
  await vi.runAllTimersAsync();
  expect(h.worker.postMessage.mock.calls).toEqual([['INIT']]);
});
