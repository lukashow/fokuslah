// @vitest-environment node
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { COMPANION_DISCONNECT_SECONDS, MOBILE_PRESENCE_TIMEOUT_SECONDS } from '@fokuslah/shared';
import { describe, expect, it } from 'vitest';

import type { CameraCalibration, EngineOutput, MonitoringConfig, SignalFrame } from './types';
import { ViolationEngine } from './violation-engine';

const calibration: CameraCalibration = {
  headBounds: { yawMin: -10, yawMax: 10, pitchMin: -15, pitchMax: 15 },
  gazeBounds: { tl: { x: 0, y: 0 }, tr: { x: 1, y: 0 }, bl: { x: 0, y: 1 }, br: { x: 1, y: 1 } },
};
const absent = { present: false };
const reading = { present: true, yawDeg: 0, pitchDeg: 0, gaze: { x: 0.5, y: 0.5 } };
const distracted = { present: true, yawDeg: 35, pitchDeg: 0, gaze: { x: 3, y: 3 } };
const webcam = (t: number, face: SignalFrame['face']): SignalFrame => ({
  t,
  source: 'WEBCAM',
  face,
  hands: null,
  fps: 10,
  phoneDetected: null,
});

function setup(components: MonitoringConfig['components'], enforcementEnabled = false) {
  let now = 0;
  let n = 0;
  const engine = new ViolationEngine({
    now: () => now,
    nextId: () => `id-${++n}`,
    isTargetDomain: (d) => d === 'games.example',
    enforcementEnabled,
  });
  engine.configure(
    {
      ...DEFAULT_PREFERENCES.monitoringDefaults,
      // Engine behaviour cases use an explicit short grace so their timings stay stable.
      violationGraceSeconds: 10,
      components,
      handSource: 'PHONE_CAMERA',
    },
    calibration,
  );
  engine.setFocusActive(true);
  return {
    engine,
    tick(t: number) {
      now = t;
      return engine.tick();
    },
  };
}

function stream(
  engine: ViolationEngine,
  from: number,
  until: number,
  observe: (t: number) => SignalFrame['face'],
) {
  const outputs: EngineOutput[] = [];
  for (let t = from; t < until; t += 100) outputs.push(...engine.pushSignal(webcam(t, observe(t))));
  return outputs;
}
const starts = (out: EngineOutput[]) =>
  out.filter((o) => o.type === 'VIOLATION_STARTED').map((o) => o.event);

describe('ViolationEngine with synthetic host inputs', () => {
  it('times delayed companion changes at observation time, ignoring replays on that source', () => {
    const { engine, tick } = setup(['HAND', 'FACE']);
    engine.pushSignal(webcam(1500, reading));
    const phone = (t: number, held: boolean): SignalFrame => ({
      t,
      source: 'PHONE_CAMERA',
      face: null,
      hands: { state: held ? 'PHONE' : 'WORKING', check: 'PASS' },
      fps: 10,
      phoneDetected: held,
    });
    engine.pushSignal(phone(1000, true));
    expect(starts(tick(11_000))).toEqual([
      { id: 'id-1', kind: 'VIOLATION', source: 'PHONE_IN_HAND', startedAt: 1000 },
    ]);
    tick(14_000);
    const release = engine.pushSignal(phone(12_000, false));
    expect(release).toContainEqual({
      type: 'VIOLATION_ENDED',
      id: 'id-1',
      endedAt: 12_000,
      endReason: 'RECOVERED',
    });
    expect(engine.pushSignal(phone(11_500, true))).toEqual([]);
  });

  it('accepts a delayed non-target tab after a tick and uses its observed change time', () => {
    const { engine, tick } = setup(['SCREEN']);
    engine.setScreenEligible(true, 0);
    const tab = (t: number, domain: string) =>
      engine.pushTab({ t, domain, generation: engine.screenGeneration });
    tab(1000, 'games.example');
    expect(starts(tick(11_000))).toHaveLength(1);
    tick(15_000);
    expect(tab(12_000, 'learn.example')).toContainEqual({
      type: 'VIOLATION_ENDED',
      id: 'id-1',
      endedAt: 12_000,
      endReason: 'RECOVERED',
    });
    expect(tab(11_999, 'games.example')).toEqual([]);
    expect(starts(tick(40_000))).toEqual([]);
  });

  it('accepts an Android lockdown acknowledgement after an unrelated tick', () => {
    const { engine, tick } = setup(['MOBILE_PRESENCE'], true);
    const timeout = MOBILE_PRESENCE_TIMEOUT_SECONDS * 1000;
    engine.pushPresence({ t: 0, androidPresent: true, lockdownAcked: false });
    expect(starts(tick(timeout))).toHaveLength(1);
    tick(timeout + 6000);
    expect(
      engine.pushPresence({ t: timeout + 3500, androidPresent: true, lockdownAcked: true }),
    ).toContainEqual({
      type: 'VIOLATION_ENDED',
      id: 'id-1',
      endedAt: timeout + 3500,
      endReason: 'RECOVERED',
    });
    expect(
      engine.pushPresence({ t: timeout + 3000, androidPresent: true, lockdownAcked: false }),
    ).toEqual([]);
    expect(starts(tick(timeout * 2 + 8000))).toEqual([]);
  });
  it.each([8000, 12_000])('AC-ATT-01: a %i ms absence with ten-second grace', (duration) => {
    const { engine } = setup(['FACE']);
    const output = [
      ...stream(engine, 0, duration, () => absent),
      ...stream(engine, duration, duration + 4000, () => reading),
    ];
    expect(starts(output)).toEqual(
      duration === 8000
        ? []
        : [{ id: 'id-1', kind: 'VIOLATION', source: 'FACE_ABSENT', startedAt: 0 }],
    );
  });

  it('uses the 30 s default grace before opening a face violation', () => {
    const engine = new ViolationEngine({
      now: () => 0,
      nextId: () => 'id-1',
    });
    engine.configure(
      { ...DEFAULT_PREFERENCES.monitoringDefaults, components: ['FACE'] },
      calibration,
    );
    engine.setFocusActive(true);
    expect(starts(stream(engine, 0, 29_900, () => absent))).toEqual([]);
    expect(starts(stream(engine, 29_900, 30_100, () => absent))).toEqual([
      { id: 'id-1', kind: 'VIOLATION', source: 'FACE_ABSENT', startedAt: 0 },
    ]);
  });

  it('AC-ATT-02: the absence window suppresses intermittent outlier poses; head suppresses gaze', () => {
    const { engine } = setup(['FACE', 'GAZE']);
    const output = stream(engine, 0, 16_000, (t) => (t % 500 === 400 ? distracted : absent));
    expect(starts(output).map((e) => e.source)).toEqual(['FACE_ABSENT']);
    const next = stream(engine, 16_000, 30_000, () => distracted);
    expect(starts(next).map((e) => e.source)).toEqual(['HEAD_OUT_OF_RANGE']);
    const gazeOnly = stream(engine, 30_000, 42_000, () => ({ ...reading, gaze: distracted.gaze }));
    expect(starts(gazeOnly).map((e) => e.source)).toEqual(['GAZE_OUT_OF_RANGE']);
  });

  it.each([true, false])(
    'AC-ATT-03: calibrated HAND idle reaches threshold unless reading (GAZE %s)',
    (withGaze) => {
      const { engine } = setup(withGaze ? ['GAZE', 'HAND'] : ['HAND']);
      engine.setHandCalibration(true, 0);
      const outputs: EngineOutput[] = [];
      for (let t = 0; t <= 125_000; t += 1000) {
        if (withGaze) outputs.push(...engine.pushSignal(webcam(t, reading)));
        outputs.push(
          ...engine.pushSignal({
            t,
            source: 'PHONE_CAMERA',
            face: null,
            hands: { state: 'IDLE', check: 'PASS' },
            phoneDetected: false,
            fps: 10,
          }),
        );
      }
      expect(starts(outputs)).toEqual(
        withGaze ? [] : [{ id: 'id-1', kind: 'VIOLATION', source: 'HAND_IDLE', startedAt: 0 }],
      );
    },
  );

  it.each([
    [false, true],
    [true, false],
    [true, true],
  ] as const)(
    'BR-MON-12: missing lockdown acknowledgement requires flag (%s), selected component (%s) and its own timeout',
    (flag, component) => {
      const { engine, tick } = setup(component ? ['MOBILE_PRESENCE'] : [], flag);
      const limit = MOBILE_PRESENCE_TIMEOUT_SECONDS * 1000;
      engine.pushPresence({ t: 0, androidPresent: true, lockdownAcked: true });
      expect(starts(tick(limit + 500))).toEqual([]);
      const loss = limit + 1000;
      engine.pushPresence({ t: loss, androidPresent: true, lockdownAcked: false });
      expect(starts(tick(loss + limit - 1))).toEqual([]);
      expect(starts(tick(loss + limit))).toEqual(
        flag && component
          ? [{ id: 'id-1', kind: 'VIOLATION', source: 'MOBILE_DISCONNECTED', startedAt: loss }]
          : [],
      );
    },
  );

  it('BR-MON-13: tab input requires a configured and eligible SCREEN interval and target match', () => {
    for (const selected of [false, true]) {
      const { engine, tick } = setup(selected ? ['SCREEN'] : []);
      const tab = (t: number, domain: string) =>
        engine.pushTab({ t, domain, generation: engine.screenGeneration });
      tab(0, 'games.example');
      expect(starts(tick(10_000))).toEqual([]);
      engine.setScreenEligible(true, 11_000);
      tab(11_000, 'learn.example');
      expect(starts(tick(22_000))).toEqual([]);
      tab(23_000, 'games.example');
      expect(starts(tick(32_999))).toEqual([]);
      expect(starts(tick(33_000))).toEqual(
        selected
          ? [{ id: 'id-1', kind: 'VIOLATION', source: 'DISTRACTING_SITE', startedAt: 23_000 }]
          : [],
      );
    }
  });

  it('acknowledges, re-arms from acknowledgement, and never auto-resumes a manually paused interval', () => {
    const { engine, tick } = setup(['FACE']);
    stream(engine, 0, 10_100, () => absent);
    expect(engine.acknowledge(10_100)).toEqual([
      { type: 'VIOLATION_ENDED', id: 'id-1', endedAt: 10_100, endReason: 'ACKNOWLEDGED' },
      { type: 'REQUEST_AUTO_RESUME' },
    ]);
    expect(starts(stream(engine, 10_100, 20_100, () => absent))).toEqual([]);
    expect(starts(engine.pushSignal(webcam(20_100, absent)))).toEqual([
      { id: 'id-2', kind: 'VIOLATION', source: 'FACE_ABSENT', startedAt: 10_100 },
    ]);
    expect(engine.setFocusActive(false, 20_200)).toEqual([
      { type: 'VIOLATION_ENDED', id: 'id-2', endedAt: 20_200, endReason: 'SESSION_PAUSED' },
    ]);
    expect(stream(engine, 20_300, 32_000, () => absent)).toEqual([]);
    expect(tick(34_000)).toEqual([]);
    engine.setFocusActive(true, 35_000);
    expect(starts(stream(engine, 35_000, 45_000, () => absent))).toEqual([]);
  });

  it('mid-focus camera loss closes its open event without recording recovery or penalizing the gap', () => {
    const { engine, tick } = setup(['FACE']);
    stream(engine, 0, 12_000, () => absent);
    const loss = engine.pushSignal(webcam(12_000, null));
    expect(loss).toContainEqual({ type: 'STATUS', component: 'FACE', status: 'LOST' });
    expect(loss.filter((o) => o.type !== 'STATUS')).toEqual([
      { type: 'VIOLATION_ENDED', id: 'id-1', endedAt: 12_000, endReason: 'SESSION_PAUSED' },
      { type: 'REQUEST_AUTO_RESUME' },
    ]);
    const gap = tick(120_000);
    expect(gap.filter((o) => o.type !== 'STATUS')).toEqual([]);
    expect(starts(stream(engine, 121_000, 130_000, () => absent))).toEqual([]);
  });

  it.each(['tick', 'new frame'] as const)(
    'late %s cannot charge a quiet companion beyond its disconnect cutoff',
    (mode) => {
      const { engine, tick } = setup(['HAND']);
      const phone = (t: number): SignalFrame => ({
        t,
        source: 'PHONE_CAMERA',
        face: null,
        hands: { state: 'PHONE', check: 'PASS' },
        fps: 10,
        phoneDetected: true,
      });
      for (let t = 0; t <= 10_000; t += 1000) engine.pushSignal(phone(t));
      const afterGap = mode === 'tick' ? tick(120_000) : engine.pushSignal(phone(120_000));
      expect(afterGap.filter((o) => o.type !== 'STATUS')).toEqual([
        {
          type: 'VIOLATION_ENDED',
          id: 'id-1',
          endedAt: 10_000 + COMPANION_DISCONNECT_SECONDS * 1000,
          endReason: 'SESSION_PAUSED',
        },
        { type: 'REQUEST_AUTO_RESUME' },
      ]);
      expect(starts(tick(129_999))).toEqual([]);
    },
  );

  it.each(['head', 'gaze'] as const)('unmeasurable %s does not count as recovery', (channel) => {
    const { engine } = setup(['FACE', 'GAZE']);
    const initial = channel === 'head' ? distracted : { ...reading, gaze: distracted.gaze };
    const open = starts(stream(engine, 0, 12_000, () => initial));
    expect(open.map((e) => e.source)).toEqual([
      channel === 'head' ? 'HEAD_OUT_OF_RANGE' : 'GAZE_OUT_OF_RANGE',
    ]);
    const loss = engine.pushSignal(
      webcam(
        12_000,
        channel === 'head' ? { present: true } : { ...reading, gaze: { x: NaN, y: 1 } },
      ),
    );
    expect(loss.filter((o) => o.type !== 'STATUS')).toEqual([
      { type: 'VIOLATION_ENDED', id: 'id-1', endedAt: 12_000, endReason: 'SESSION_PAUSED' },
      { type: 'REQUEST_AUTO_RESUME' },
    ]);
  });
});
