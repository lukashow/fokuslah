import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineOutput } from '@/features/attention-monitoring/engine/types';
import { ScreenEvents } from './screen-events';
const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/api-client', () => ({ api: { POST: post } }));
const started: EngineOutput = {
  type: 'VIOLATION_STARTED',
  event: { id: 'episode', kind: 'VIOLATION', source: 'SCREEN_IRRELEVANT', startedAt: 1000 },
};
const close = (endReason: 'SESSION_PAUSED' | 'RECOVERED'): EngineOutput => ({
  type: 'VIOLATION_ENDED',
  id: 'episode',
  endedAt: 2000,
  endReason,
});
function setup(owner = () => true) {
  const fail = vi.fn(),
    changed = vi.fn();
  return {
    sink: new ScreenEvents('session', 'socket', fail, changed, () => true, owner),
    fail,
    changed,
  };
}
describe('standard focus pipeline for qualified screen events', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    post.mockReset().mockResolvedValue({ data: {} });
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });
  it.each([true, false])(
    'a queued site action follows tab eligibility, not visual Privacy Pause (%s)',
    async (tabCurrent) => {
      const { sink } = setup();
      const site: EngineOutput = {
        type: 'VIOLATION_STARTED',
        event: {
          kind: 'VIOLATION',
          source: 'DISTRACTING_SITE',
          id: 'site',
          startedAt: 1000,
        },
      };
      let visualCurrent = true;
      const queued = sink.deliver(
        [site, { type: 'REQUEST_AUTO_PAUSE', distractionEventId: 'site' }],
        null,
        () => visualCurrent,
        () => tabCurrent,
      );
      visualCurrent = false;
      await queued;
      expect(post.mock.calls.some(([path]) => path.endsWith('/auto-pause'))).toBe(tabCurrent);
    },
  );
  it('flushes a failed close with its original id after reconnect, without replaying a timer command', async () => {
    const { sink } = setup();
    post.mockRejectedValueOnce(new Error('offline'));
    await sink.deliver([started, { type: 'REQUEST_AUTO_PAUSE', distractionEventId: 'episode' }]);
    post.mockRejectedValueOnce(new Error('offline'));
    await sink.deliver([close('SESSION_PAUSED')]);
    await sink.finish();
    expect(post.mock.calls.map((c) => c[0])).toEqual(
      Array(3).fill('/focus-sessions/{id}/distractions'),
    );
    expect(post.mock.calls[2]?.[1].body.events[0]).toMatchObject({
      id: 'episode',
      endReason: 'SESSION_PAUSED',
      endedAt: new Date(2000).toISOString(),
    });
  });
  it('discards failed metadata on logout before retry', async () => {
    let same = true;
    const { sink } = setup(() => same);
    post.mockRejectedValueOnce(new Error('offline'));
    await sink.deliver([started]);
    same = false;
    await vi.advanceTimersByTimeAsync(6000);
    expect(post).toHaveBeenCalledOnce();
  });
  it('reconciles a still-current automatic pause and its own recovery after separate telemetry retries', async () => {
    const { sink } = setup();
    post.mockRejectedValueOnce(new Error('offline'));
    await sink.deliver([started, { type: 'REQUEST_AUTO_PAUSE', distractionEventId: 'episode' }]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(post.mock.calls.at(-1)?.[0]).toBe('/focus-sessions/{id}/auto-pause');
    post.mockRejectedValueOnce(new Error('offline'));
    await sink.deliver([close('RECOVERED'), { type: 'REQUEST_AUTO_RESUME' }]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(post.mock.calls.at(-1)?.[0]).toBe('/focus-sessions/{id}/auto-resume');
  });
  it('upserts only episode metadata before requesting automatic pause; true recovery resumes', async () => {
    const { sink, fail } = setup();
    await sink.deliver(
      [started, { type: 'REQUEST_AUTO_PAUSE', distractionEventId: 'episode' }],
      null,
    );
    await sink.deliver([close('RECOVERED'), { type: 'REQUEST_AUTO_RESUME' }]);
    expect(post.mock.calls.map((c) => c[0])).toEqual([
      '/focus-sessions/{id}/distractions',
      '/focus-sessions/{id}/auto-pause',
      '/focus-sessions/{id}/distractions',
      '/focus-sessions/{id}/auto-resume',
    ]);
    const startedRow = {
      id: 'episode',
      kind: 'VIOLATION',
      source: 'SCREEN_IRRELEVANT',
      startedAt: new Date(1000).toISOString(),
      platform: 'WEB',
      category: null,
    };
    expect(post.mock.calls[0]?.[1]).toEqual({
      params: { path: { id: 'session' } },
      body: { connectionId: 'socket', events: [startedRow] },
    });
    expect(post.mock.calls[2]?.[1].body.events).toEqual([
      { ...startedRow, endedAt: new Date(2000).toISOString(), endReason: 'RECOVERED' },
    ]);
    expect(fail).not.toHaveBeenCalled();
  });
  it('technical close sends one end and never resumes or creates another violation', async () => {
    const { sink } = setup();
    await sink.deliver([started]);
    await sink.deliver([close('SESSION_PAUSED'), { type: 'REQUEST_AUTO_RESUME' }]);
    await sink.deliver([close('SESSION_PAUSED'), { type: 'REQUEST_AUTO_RESUME' }]);
    expect(post.mock.calls.map((c) => c[0])).toEqual([
      '/focus-sessions/{id}/distractions',
      '/focus-sessions/{id}/distractions',
    ]);
  });
  it('forwards site violations as episode metadata, without browsing context or AI category', async () => {
    const { sink } = setup();
    const event = {
      id: 'episode',
      kind: 'VIOLATION',
      source: 'DISTRACTING_SITE',
      startedAt: 1000,
      domain: 'example.com',
    } as const;
    await sink.deliver([{ type: 'VIOLATION_STARTED', event }]);
    expect(post.mock.calls[0]?.[1].body.events).toEqual([
      {
        id: 'episode',
        kind: 'VIOLATION',
        source: 'DISTRACTING_SITE',
        startedAt: new Date(1000).toISOString(),
        platform: 'WEB',
        category: null,
      },
    ]);
    await sink.deliver([close('SESSION_PAUSED'), { type: 'REQUEST_AUTO_RESUME' }]);
    expect(post.mock.calls.map(([path]) => path)).toEqual(
      Array(2).fill('/focus-sessions/{id}/distractions'),
    );
  });
  it('suppression during upsert invalidates its queued pause', async () => {
    let epoch = 1;
    post.mockImplementationOnce(async () => {
      epoch++;
      return { data: {} };
    });
    const { sink } = setup();
    await sink.deliver(
      [started, { type: 'REQUEST_AUTO_PAUSE', distractionEventId: 'episode' }],
      null,
      () => epoch === 1,
    );
    expect(post.mock.calls.map((c) => c[0])).toEqual(['/focus-sessions/{id}/distractions']);
  });
  it('queued work cannot cross owner change and a failed upsert never pauses', async () => {
    const { sink } = setup(() => false);
    await sink.deliver([started, { type: 'REQUEST_AUTO_PAUSE', distractionEventId: 'episode' }]);
    expect(post).not.toHaveBeenCalled();
    const next = setup();
    post.mockResolvedValueOnce({ error: { error: { code: 'NOT_FOUND' } } });
    await next.sink.deliver([
      started,
      { type: 'REQUEST_AUTO_PAUSE', distractionEventId: 'episode' },
    ]);
    expect(next.fail).toHaveBeenCalledOnce();
    expect(post).toHaveBeenCalledTimes(1);
  });
});
