// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { ViolationEngine } from '../../attention-monitoring/engine/violation-engine';
import type { EngineOutput } from '../../attention-monitoring/engine/types';
import { ScreenHost } from './screen-host';
import {
  ScreenQuotaError,
  type ChangeDetector,
  type DispatchWindow,
  type ScreenHostGate,
  type ScreenHostPorts,
  type ScreenObservation,
} from './types';

const eligible: ScreenHostGate = {
  host: true,
  focus: true,
  consent: true,
  boundReady: true,
  privacy: 'ELIGIBLE',
  contextKey: 'revision-1',
  quota: 'READY',
  quotaPeriod: 'day1',
  screenHeartbeatSeconds: 60,
};
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
function setup(
  withDetector = false,
  lastDispatch?: DispatchWindow,
  visualPrivacy?: ScreenHostPorts['visualPrivacy'],
) {
  let now = 1000;
  let live = true;
  const events: EngineOutput[] = [];
  let worker: Parameters<ChangeDetector['watch']>[1] | undefined;
  const scopes: AbortSignal[] = [];
  const watch: ChangeDetector['watch'] = (signal, notify) => {
    scopes.push(signal);
    worker = notify;
  };
  const img = () => new Blob(['test-only'], { type: 'image/jpeg' });
  const capture = vi.fn(async (_signal: AbortSignal) => img());
  const stop = vi.fn(() => {
    live = false;
  });
  const result = (
    relevance: ScreenObservation['relevance'],
    confidence = 0.9,
  ): ScreenObservation => ({
    id: String(now),
    evidenceRevision: 'prompt-a',
    checkedAt: new Date(now).toISOString(),
    category: null,
    relevance,
    confidence,
    quota: { used: 1, limit: 600 },
  });
  const upload = vi.fn(async (_blob: Blob, _at: string, _signal: AbortSignal) =>
    result('RELEVANT'),
  );
  const engine = new ViolationEngine({ now: () => now, nextId: () => 'violation' });
  engine.configure(
    {
      components: ['SCREEN'],
      handSource: 'PHONE_CAMERA',
      violationGraceSeconds: 10,
      handIdleThresholdSeconds: 120,
      autoPauseOnViolation: false,
      screenHeartbeatSeconds: 60,
      alertTypes: [],
    },
    null,
  );
  engine.setFocusActive(true, now);
  const host = new ScreenHost({
    engine,
    lastDispatch,
    visualPrivacy,
    share: { isLive: () => live, stop, capture, surface: 'monitor' },
    now: () => now,
    upload,
    onOutput: (out) => events.push(...out),
    onState: () => {},
    ...(withDetector ? { detector: { watch } } : {}),
  });
  const tick = async (time: number) => {
    now = time;
    await host.tick();
    await flush();
  };
  const update = async (partial: Partial<ScreenHostGate> = {}) => {
    host.update({ ...eligible, ...partial });
    await flush();
  };
  return {
    host,
    engine,
    capture,
    stop,
    upload,
    result,
    update,
    tick,
    img,
    scopes,
    events,
    notify: (ev: Parameters<NonNullable<typeof worker>>[0]) => worker?.(ev),
    ended: () => {
      live = false;
    },
    set: (n: number) => {
      now = n;
    },
  };
}
describe('host evidence and changes', () => {
  it('frees its dispatch slot after a candidate deadline and uploads on the next heartbeat', async () => {
    const window: DispatchWindow = { at: -Infinity };
    const h = setup(false, window);
    h.capture.mockRejectedValueOnce(new DOMException('Screen sampling stopped', 'AbortError'));
    await h.update();
    expect(window.inFlight).toBeUndefined();
    expect(h.upload).not.toHaveBeenCalled();
    await h.tick(61_001);
    expect(h.upload).toHaveBeenCalledTimes(1);
    expect(h.stop).not.toHaveBeenCalled();
    expect(window.inFlight).toBeUndefined();
  });
  it('never samples or uploads in browser-only mode without a veto', async () => {
    const h = setup(false, undefined, { mode: 'BROWSER_ONLY' });
    await h.update();
    await h.tick(120000);
    expect(h.capture).not.toHaveBeenCalled();
    expect(h.upload).not.toHaveBeenCalled();
    expect(h.host.state.status).toBe('SUPPRESSED');
  });
  it.each(['SENSITIVE', 'UNAVAILABLE'] as const)(
    'veto %s drops the exact candidate and discards pending confirmation',
    async (verdict) => {
      const inspect = vi
        .fn<NonNullable<NonNullable<ScreenHostPorts['visualPrivacy']>['inspect']>>()
        .mockResolvedValueOnce('CLEAR')
        .mockResolvedValueOnce(verdict)
        .mockResolvedValue('CLEAR');
      const h = setup(false, undefined, { mode: 'BROWSER_ONLY', inspect });
      h.upload.mockImplementation(async () => h.result('IRRELEVANT', 0.7));
      await h.update();
      expect(inspect.mock.calls[0]?.[0]).toBe(h.upload.mock.calls[0]?.[0]);
      await h.tick(61000);
      expect(h.upload).toHaveBeenCalledTimes(1);
      expect(h.host.state.status).toBe('SUPPRESSED');
      expect(h.engine.pendingScreenConfirmationAt).toBeUndefined();
      await h.tick(124000);
      expect(h.upload).toHaveBeenCalledTimes(2);
      expect(h.events.some((e) => e.type === 'VIOLATION_STARTED')).toBe(false);
    },
  );
  it.each(['prompt-b', null])(
    'AC-SCR-14: drops confirmation across changed or missing server proof (%s)',
    async (revision) => {
      const h = setup();
      h.upload.mockImplementation(async () => h.result('IRRELEVANT', 0.7));
      await h.update();
      expect(h.engine.pendingScreenConfirmationAt).toBe(1000);
      h.upload.mockImplementationOnce(async () => ({
        ...h.result('IRRELEVANT'),
        evidenceRevision: revision,
      }));
      await h.tick(6000);
      expect(h.engine.pendingScreenConfirmationAt).toBeUndefined();
      expect(h.events.some((e) => e.type === 'VIOLATION_STARTED')).toBe(false);
      await h.tick(11000);
      expect(h.engine.pendingScreenConfirmationAt).toBe(11000);
      await h.tick(16000);
      expect(h.events).toContainEqual(
        expect.objectContaining({
          type: 'VIOLATION_STARTED',
          event: expect.objectContaining({ startedAt: 11000 }),
        }),
      );
    },
  );
  it('AC-SCR-12: replacing a share cannot overlap an unsettled upload or bypass the minimum gap', async () => {
    const window = { at: -Infinity };
    const a = setup(false, window);
    const b = setup(false, window);
    let finish!: () => void;
    a.upload.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return a.result('IRRELEVANT');
    });
    await a.update();
    a.host.dispose();
    await b.update();
    await b.tick(6000);
    expect(b.capture).not.toHaveBeenCalled();
    finish();
    await flush();
    b.set(5999);
    await b.tick(5999);
    expect(b.capture).not.toHaveBeenCalled();
    await b.tick(6000);
    expect(b.upload).toHaveBeenCalledTimes(1);
    expect(b.engine.pendingScreenConfirmationAt).toBeUndefined();
    expect(a.events.some((e) => e.type === 'VIOLATION_STARTED')).toBe(false);
  });
  it('falls back visibly when a previously ready detector hangs and still sends the heartbeat', async () => {
    const h = setup(true);
    await h.update();
    h.notify('READY');
    expect(h.host.state.mode).toBe('CHANGE_DRIVEN');
    await h.tick(61000);
    expect(h.host.state.mode).toBe('HEARTBEAT_ONLY');
    expect(h.upload).toHaveBeenCalledTimes(2);
    h.notify('READY');
    expect(h.host.state.mode).toBe('CHANGE_DRIVEN');
  });
  it.each([
    [20, 20000],
    [1, 5000],
    [undefined, 30000],
  ])(
    'uses a %s-second snapshot heartbeat, never below the dispatch gap',
    async (screenHeartbeatSeconds, expected) => {
      const h = setup();
      await h.update({ screenHeartbeatSeconds });
      await h.tick(1000 + Number(expected) - 1);
      expect(h.upload).toHaveBeenCalledTimes(1);
      await h.tick(1000 + Number(expected));
      expect(h.upload).toHaveBeenCalledTimes(2);
    },
  );
  it('spaces actual network dispatches after a slow grab/encode', async () => {
    const h = setup(true);
    let resolve!: (b: Blob) => void;
    h.capture.mockImplementationOnce(
      () =>
        new Promise<Blob>((r) => {
          resolve = r;
        }),
    );
    await h.update();
    h.notify('READY');
    h.notify('CHANGE');
    h.set(17000);
    resolve(h.img());
    await flush();
    expect(h.upload.mock.calls[0]?.[1]).toBe(new Date(17000).toISOString());
    await h.tick(19500);
    expect(h.upload).toHaveBeenCalledTimes(1);
    await h.tick(22000);
    expect(h.upload).toHaveBeenCalledTimes(2);
  });
  it('AC-SCR-01/13: fresh confirmation on an unchanged screen; real engine starts at first check and recovers on fresh RELEVANT', async () => {
    const h = setup();
    h.upload.mockImplementation(async () => h.result('IRRELEVANT', 0.7));
    await h.update();
    expect(h.capture).toHaveBeenCalledTimes(1);
    await h.tick(5999);
    expect(h.capture).toHaveBeenCalledTimes(1);
    await h.tick(6000);
    expect(h.capture).toHaveBeenCalledTimes(2);
    expect(h.capture.mock.results[0]?.value).not.toBe(h.capture.mock.results[1]?.value);
    expect(h.events).toContainEqual({
      type: 'VIOLATION_STARTED',
      event: { id: 'violation', kind: 'VIOLATION', source: 'SCREEN_IRRELEVANT', startedAt: 1000 },
    });
    await h.tick(11000);
    expect(h.capture).toHaveBeenCalledTimes(2);
    h.upload.mockImplementation(async () => h.result('RELEVANT'));
    await h.tick(66000);
    expect(h.events).toContainEqual({
      type: 'VIOLATION_ENDED',
      id: 'violation',
      endReason: 'RECOVERED',
      endedAt: 66000,
    });
  });
  it('AC-SCR-02/13: replay, uncertainty, low confidence and repeated changes do not confirm or schedule a rolling retry', async () => {
    const h = setup(true);
    const original = h.result('IRRELEVANT', 0.7);
    h.upload.mockResolvedValue(original);
    await h.update();
    h.notify('READY');
    await h.tick(6000);
    await h.tick(11000);
    expect(h.upload).toHaveBeenCalledTimes(2);
    h.notify('CHANGE');
    h.upload.mockImplementation(async () => h.result('UNCERTAIN'));
    await h.tick(12000);
    h.notify('CHANGE');
    h.upload.mockImplementation(async () => h.result('IRRELEVANT', 0.5));
    await h.tick(17000);
    h.notify('CHANGE');
    h.upload.mockImplementation(async () => ({ ...h.result('IRRELEVANT'), id: original.id }));
    await h.tick(22000);
    expect(h.events.some((e) => e.type === 'VIOLATION_STARTED')).toBe(false);
    h.notify('CHANGE');
    h.upload.mockImplementation(async () => h.result('IRRELEVANT', 0.71));
    await h.tick(27000);
    expect(h.events.filter((e) => e.type === 'VIOLATION_STARTED')).toHaveLength(1);
    expect(h.engine.pendingScreenConfirmationAt).toBeUndefined();
  });
  it('dispatches a fresh eligible change immediately without waiting for the heartbeat or timer tick', async () => {
    const h = setup(true);
    await h.update();
    expect(h.upload).toHaveBeenCalledTimes(1);
    h.set(11000);
    h.notify('READY');
    h.notify('CHANGE');
    h.notify('CHANGE');
    await flush();
    expect(h.upload).toHaveBeenCalledTimes(2);
  });
  it('AC-SCR-12: worker readiness, coalesced motion, min gap, fallback after failure and one heartbeat when waking from background', async () => {
    const h = setup(true);
    await h.update();
    expect(h.host.state.mode).toBe('HEARTBEAT_ONLY');
    h.notify('CHANGE');
    await h.tick(9000);
    expect(h.upload).toHaveBeenCalledTimes(1);
    h.notify('READY');
    h.notify('CHANGE');
    h.notify('CHANGE');
    await h.tick(9100);
    expect(h.upload).toHaveBeenCalledTimes(2);
    for (let t = 9200; t < 14100; t += 100) {
      h.notify('CHANGE');
      await h.tick(t);
    }
    expect(h.upload).toHaveBeenCalledTimes(2);
    await h.tick(14100);
    expect(h.upload).toHaveBeenCalledTimes(3);
    h.notify('UNAVAILABLE');
    h.notify('CHANGE');
    await h.tick(74099);
    expect(h.upload).toHaveBeenCalledTimes(3);
    await h.tick(74100);
    await h.tick(900000);
    await h.tick(900001);
    expect(h.upload).toHaveBeenCalledTimes(5);
  });
  it('AC-SCR-13: failure never counts as evidence; degraded recovers on success with no fast retry burst', async () => {
    const h = setup();
    h.upload.mockRejectedValue(Error('fixture'));
    await h.update();
    await h.tick(61000);
    await h.tick(121000);
    expect(h.host.state.status).toBe('DEGRADED');
    expect(h.events.filter((e) => e.type === 'VIOLATION_STARTED')).toEqual([]);
    h.upload.mockImplementation(async () => h.result('IRRELEVANT'));
    await h.tick(181000);
    expect(h.host.state.status).toBe('ACTIVE');
    await h.tick(186000);
    expect(h.events.filter((e) => e.type === 'VIOLATION_STARTED')).toHaveLength(1);
  });
  it.each(['last slot', 'HTTP 429'])(
    'AC-SCR-13: %s stops sampling and expediting until authoritative reset',
    async (kind) => {
      const h = setup();
      if (kind === 'last slot')
        h.upload.mockResolvedValue({
          ...h.result('IRRELEVANT', 0.7),
          quota: { used: 600, limit: 600 },
        });
      else h.upload.mockRejectedValue(new ScreenQuotaError());
      await h.update();
      await h.tick(300000);
      await h.update({ contextKey: 'new' });
      expect(h.host.state.status).toBe('QUOTA_EXHAUSTED');
      // A failed refresh is retryable even when an earlier response exhausted
      // that period. Recovery in the same known period must not reopen sampling.
      await h.update({ quota: 'UNAVAILABLE' });
      expect(h.host.state.status).toBe('QUOTA_UNAVAILABLE');
      await h.update();
      expect(h.host.state.status).toBe('QUOTA_EXHAUSTED');
      expect(h.capture).toHaveBeenCalledTimes(1);
      h.upload.mockImplementation(async () => h.result('RELEVANT'));
      await h.update({ quotaPeriod: 'day2' });
      expect(h.capture).toHaveBeenCalledTimes(2);
      expect(h.events.filter((e) => e.type === 'VIOLATION_STARTED')).toEqual([]);
    },
  );
});
describe('fail-closed observation generations', () => {
  it('regression: pending and unavailable quota block all pixels without reporting exhaustion (BR-SCR-07)', async () => {
    const h = setup();
    await h.update({ quota: 'LOADING' });
    expect(h.host.state.status).toBe('QUOTA_LOADING');
    await h.update({ quota: 'UNAVAILABLE' });
    expect(h.host.state.status).toBe('QUOTA_UNAVAILABLE');
    expect(h.capture).not.toHaveBeenCalled();
    expect(h.upload).not.toHaveBeenCalled();
    await h.update({ quota: 'READY' });
    expect(h.upload).toHaveBeenCalledOnce();
    expect(h.host.state.status).toBe('ACTIVE');
  });
  it('never uploads if the shared engine paused between the sample and dispatch, before a UI refresh', async () => {
    const h = setup();
    let resolve!: (b: Blob) => void;
    h.capture.mockImplementationOnce(
      () =>
        new Promise<Blob>((r) => {
          resolve = r;
        }),
    );
    await h.update();
    h.engine.setFocusActive(false);
    resolve(h.img());
    await flush();
    expect(h.upload).not.toHaveBeenCalled();
    expect(h.host.state.status).toBe('SUSPENDED');
  });
  it('publishes verdict metadata only, without frame data, image object, tab context, or a derivative cache', async () => {
    const h = setup();
    h.capture.mockResolvedValue(new Blob(['private-fixture-frame'], { type: 'image/jpeg' }));
    await h.update();
    expect(h.host.state).toEqual({
      mode: 'HEARTBEAT_ONLY',
      status: 'ACTIVE',
      inFlight: false,
      lastCheck: { checkedAt: new Date(1000).toISOString(), relevance: 'RELEVANT', category: null },
    });
    await h.update({ privacy: 'UNKNOWN' });
    expect(h.host.state.lastCheck).toBeUndefined();
    expect(JSON.stringify([h.host.state, h.events])).not.toContain('private-fixture-frame');
  });
  it.each([
    { boundReady: false },
    { privacy: 'EXCLUDED' } as const,
    { privacy: 'UNKNOWN' } as const,
    { host: false },
    { consent: false },
    { focus: false },
    { quota: 'EXHAUSTED' } as const,
    { quota: 'UNAVAILABLE' } as const,
    { quota: 'LOADING' } as const,
  ])('never samples blocked state %o', async (gate) => {
    const h = setup(true);
    await h.update(gate);
    await h.tick(400000);
    expect(h.capture).not.toHaveBeenCalled();
    expect(h.upload).not.toHaveBeenCalled();
    expect(h.scopes).toHaveLength(0);
  });
  it('AC-SCR-14: invalidate in-flight capture on tab suppression; abort the detector, ignore late signals, purge history, fresh baseline on exit', async () => {
    const h = setup(true);
    let resolve!: (b: Blob) => void;
    h.capture.mockImplementationOnce(
      () =>
        new Promise<Blob>((r) => {
          resolve = r;
        }),
    );
    await h.update();
    const signal = h.capture.mock.calls[0]![0];
    h.notify('READY');
    await h.tick(66000);
    expect(h.capture).toHaveBeenCalledTimes(1);
    await h.update({ privacy: 'EXCLUDED' });
    expect(signal.aborted).toBe(true);
    expect(h.scopes[0]?.aborted).toBe(true);
    h.notify('READY');
    h.notify('CHANGE');
    resolve(h.img());
    await flush();
    expect(h.upload).not.toHaveBeenCalled();
    expect(h.host.state).toEqual({ mode: 'HEARTBEAT_ONLY', status: 'SUPPRESSED', inFlight: false });
    await h.update({ contextKey: 'resumed' });
    expect(h.upload).toHaveBeenCalledTimes(1);
  });
  it.each(['task', 'target', 'config', 'tab', 'host', 'share'])(
    'invalidates a pending result on %s revision and holds one physical request',
    async (change) => {
      const h = setup();
      let resolve!: (r: ScreenObservation) => void;
      h.upload.mockImplementationOnce(
        () =>
          new Promise<ScreenObservation>((r) => {
            resolve = r;
          }),
      );
      await h.update();
      const result = h.result('IRRELEVANT');
      h.set(9000);
      await h.update({ contextKey: change });
      expect(h.upload.mock.calls[0]![2].aborted).toBe(true);
      expect(h.capture).toHaveBeenCalledTimes(1);
      resolve(result);
      await flush();
      expect(h.engine.pendingScreenConfirmationAt).toBeUndefined();
      expect(h.host.state.lastCheck).toBeUndefined();
      await h.tick(9001);
      expect(h.capture).toHaveBeenCalledTimes(2);
    },
  );
  it('pauses or disconnects without recovery or implicit reconnect, and disposes on logout/end', async () => {
    const h = setup(true);
    h.upload.mockImplementation(async () => h.result('IRRELEVANT', 0.7));
    await h.update();
    await h.tick(6000);
    h.set(7000);
    h.events.push(...h.engine.setFocusActive(false));
    await h.update({ focus: false, boundReady: false });
    await h.update({ focus: false, boundReady: true });
    await h.tick(100000);
    expect(h.events.filter((e) => e.type === 'VIOLATION_ENDED')).toEqual([
      { type: 'VIOLATION_ENDED', id: 'violation', endReason: 'SESSION_PAUSED', endedAt: 7000 },
    ]);
    expect(h.capture).toHaveBeenCalledTimes(2);
    h.host.dispose();
    await h.update();
    // The share lease, not the host, owns the captured track.
    expect(h.stop).not.toHaveBeenCalled();
  });
  it('does not dispatch if tracks stop while capturing or after consent revocation', async () => {
    const h = setup();
    let resolve!: (b: Blob) => void;
    h.capture.mockImplementationOnce(
      () =>
        new Promise<Blob>((r) => {
          resolve = r;
        }),
    );
    await h.update();
    h.ended();
    resolve(h.img());
    await flush();
    expect(h.upload).not.toHaveBeenCalled();
    await h.update({ consent: false });
    expect(h.stop).not.toHaveBeenCalled();
    expect(h.host.state.status).toBe('SUSPENDED');
  });
});
