// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ViolationEngine } from './violation-engine';
import type { ScreenResult } from './types';

function setup() {
  let now = 0;
  let serial = 0;
  const engine = new ViolationEngine({
    now: () => now,
    nextId: () => String(++serial),
    isTargetDomain: (d) => d === 'games.test',
  });
  engine.configure(
    {
      components: ['SCREEN'],
      handSource: 'PHONE_CAMERA',
      violationGraceSeconds: 10,
      handIdleThresholdSeconds: 120,
      autoPauseOnViolation: true,
      screenHeartbeatSeconds: 60,
      alertTypes: ['SOUND'],
    },
    null,
  );
  engine.setFocusActive(true, 0);
  engine.setScreenEligible(true, 0);
  const send = (
    t: number,
    relevance: ScreenResult['relevance'],
    opts: Partial<ScreenResult> = {},
  ) =>
    engine.pushScreen({
      t,
      observationId: String(t),
      generation: engine.screenGeneration,
      relevance,
      confidence: 0.7,
      ...opts,
    });
  return {
    engine,
    send,
    tick: (t: number) => {
      now = t;
      return engine.tick();
    },
  };
}

describe('pure host screen hook (not the M4 upload or scheduling pipeline)', () => {
  it('confirms only distinct fresh observations, backdates onset and recovers at checkedAt', () => {
    const { engine, send, tick } = setup();
    expect(send(10, 'IRRELEVANT')).toEqual([]);
    expect(send(11, 'IRRELEVANT', { observationId: '10' })).toEqual([]);
    expect(send(12, 'IRRELEVANT', { cached: true })).toEqual([]);
    expect(send(13, 'UNCERTAIN')).toEqual([]);
    expect(send(14, 'IRRELEVANT', { confidence: 0.69 })).toEqual([]);
    expect(send(12, 'IRRELEVANT')).toEqual([]);
    expect(
      engine.pushTab({ t: 15, generation: engine.screenGeneration, domain: 'other.test' }),
    ).toEqual([]);
    tick(30);
    expect(send(20, 'IRRELEVANT')).toContainEqual({
      type: 'VIOLATION_STARTED',
      event: { source: 'SCREEN_IRRELEVANT', kind: 'VIOLATION', id: '1', startedAt: 10 },
    });
    expect(send(25, 'RELEVANT', { confidence: 0.2 })).toEqual([]);
    expect(send(26, 'UNCERTAIN')).toEqual([]);
    expect(send(27, 'RELEVANT')).toContainEqual({
      type: 'VIOLATION_ENDED',
      id: '1',
      endedAt: 27,
      endReason: 'RECOVERED',
    });
  });
  it('confirms a single strongly irrelevant result immediately and alerts', () => {
    const { send } = setup();
    const output = send(10, 'IRRELEVANT', { confidence: 0.8 });
    expect(output).toContainEqual(
      expect.objectContaining({
        type: 'VIOLATION_STARTED',
        event: expect.objectContaining({
          source: 'SCREEN_IRRELEVANT',
          startedAt: 10,
        }),
      }),
    );
    expect(output).toContainEqual(
      expect.objectContaining({ type: 'ALERT', source: 'SCREEN_IRRELEVANT' }),
    );
  });
  it('degrades after three failures, discards pending evidence, and requires fresh confirmation after recovery', () => {
    const { send } = setup();
    send(1, 'IRRELEVANT');
    expect(send(2, 'ERROR')).toEqual([]);
    expect(send(3, 'ERROR')).toEqual([]);
    expect(send(4, 'ERROR')).toContainEqual({
      type: 'STATUS',
      component: 'SCREEN',
      status: 'DEGRADED',
    });
    expect(send(5, 'IRRELEVANT')).toEqual([{ type: 'STATUS', component: 'SCREEN', status: 'OK' }]);
    expect(send(6, 'IRRELEVANT')).toContainEqual(
      expect.objectContaining({
        type: 'VIOLATION_STARTED',
        event: expect.objectContaining({ startedAt: 5 }),
      }),
    );
  });
  it('invalidates late check and tab callbacks on suppression and requires explicit resume after disconnect', () => {
    const { engine, send, tick } = setup();
    const previous = engine.screenGeneration;
    send(1, 'IRRELEVANT');
    engine.setScreenEligible(false, 2);
    expect(send(3, 'IRRELEVANT')).toEqual([]);
    engine.setScreenEligible(true, 4);
    expect(send(5, 'IRRELEVANT', { generation: previous })).toEqual([]);
    expect(engine.pushTab({ t: 6, domain: 'games.test', generation: previous })).toEqual([]);
    expect(send(7, 'IRRELEVANT')).toEqual([]);
    send(8, 'IRRELEVANT');
    const bound = engine.screenGeneration;
    expect(engine.setFocusActive(false, 9)).toEqual([
      { type: 'VIOLATION_ENDED', id: '1', endReason: 'SESSION_PAUSED', endedAt: 9 },
    ]);
    expect(engine.setScreenEligible(true, 10)).toEqual([]);
    expect(tick(20_000)).toEqual([]);
    engine.setFocusActive(true, 20_001);
    engine.setScreenEligible(true, 20_002);
    expect(send(20_003, 'IRRELEVANT', { generation: bound })).toEqual([]);
    expect(send(20_004, 'IRRELEVANT')).toEqual([]);
  });
  it('requires independent post-ack evidence, even when an older in-flight check arrives late', () => {
    const { engine, send } = setup();
    send(1, 'IRRELEVANT');
    send(2, 'IRRELEVANT');
    engine.acknowledge(10);
    expect(send(9, 'IRRELEVANT')).toEqual([]);
    expect(send(11, 'IRRELEVANT')).toEqual([]);
    expect(send(12, 'IRRELEVANT')).toContainEqual(
      expect.objectContaining({ event: expect.objectContaining({ id: '2', startedAt: 11 }) }),
    );
  });
  it.each(['technical pause', 'sensitive page'])(
    'honors a delayed %s at its effective cutoff, not the last timer tick',
    (reason) => {
      const { engine, send, tick } = setup();
      send(1, 'IRRELEVANT');
      send(2, 'IRRELEVANT');
      const old = engine.screenGeneration;
      tick(11000);
      const out =
        reason === 'technical pause'
          ? engine.setFocusActive(false, 10900)
          : engine.setScreenEligible(false, 10900);
      expect(out).toContainEqual({
        type: 'VIOLATION_ENDED',
        id: '1',
        endedAt: 10900,
        endReason: 'SESSION_PAUSED',
      });
      expect(send(11001, 'IRRELEVANT', { generation: old })).toEqual([]);
    },
  );
});
