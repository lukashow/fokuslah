import { describe, expect, it } from 'vitest';

import { EpisodeTracker, type EpisodeCondition, type EpisodePolicy } from './episodes';

const policy: EpisodePolicy = { autoPause: true, sound: true, overlay: true };
const face: EpisodeCondition = { source: 'FACE_ABSENT', state: 'active', graceMs: 10_000 };
const hand: EpisodeCondition = { source: 'HAND_IDLE', state: 'active', graceMs: 120_000 };
function tracker() {
  let id = 0;
  return new EpisodeTracker(() => String(++id));
}
const start = (id: string, source: EpisodeCondition['source'], startedAt: number) => ({
  type: 'VIOLATION_STARTED',
  event: { id, kind: 'VIOLATION', source, startedAt },
});
const end = (id: string, endedAt: number, endReason: string) => ({
  type: 'VIOLATION_ENDED',
  id,
  endedAt,
  endReason,
});
const alert = (source: EpisodeCondition['source'], repeat: number) => ({
  type: 'ALERT',
  source,
  repeat,
});
const pause = (distractionEventId: string) => ({ type: 'REQUEST_AUTO_PAUSE', distractionEventId });
const resume = { type: 'REQUEST_AUTO_RESUME' };

describe('episode tracker', () => {
  it('discards short onsets; confirms at exact per-source grace, backdated to onset (AC-ATT-01)', () => {
    const e = tracker();
    expect(e.update(0, [face], policy)).toEqual([]);
    expect(e.update(8000, [{ ...face, state: 'clear' }], policy)).toEqual([]);
    expect(e.update(20_000, [face], policy)).toEqual([]);
    expect(e.update(29_999, [face], policy)).toEqual([]);
    expect(e.update(30_000, [face], policy)).toEqual([
      start('1', face.source, 20_000),
      alert(face.source, 0),
      pause('1'),
    ]);
    expect(e.update(32_000, [face], policy)).toEqual([]);
    expect(e.update(32_000, [hand], policy)).toEqual([]);
    expect(e.update(151_999, [hand], policy)).toEqual([]);
    expect(e.update(152_000, [hand], policy)).toEqual([
      start('2', hand.source, 32_000),
      alert(hand.source, 0),
    ]);
  });

  it('requires stable clearance, resets flicker, and resumes only after every cause ends', () => {
    const e = tracker();
    const phone: EpisodeCondition = { ...face, source: 'PHONE_IN_HAND' };
    const clearFace: EpisodeCondition = { ...face, state: 'clear' };
    const clearPhone: EpisodeCondition = { ...phone, state: 'clear' };
    e.update(0, [face, phone], policy);
    expect(e.update(10_000, [face, phone], policy)).toEqual([
      start('1', face.source, 0),
      alert(face.source, 0),
      start('2', phone.source, 0),
      alert(phone.source, 0),
      pause('1'),
    ]);
    expect(e.update(12_000, [clearFace], policy)).toEqual([]);
    expect(e.update(13_999, [face], policy)).toEqual([]);
    expect(e.update(15_000, [clearFace], policy)).toEqual([]);
    expect(e.update(17_000, [clearFace, clearPhone], policy)).toEqual([
      end('1', 15_000, 'RECOVERED'),
    ]);
    expect(e.update(19_000, [clearPhone], policy)).toEqual([end('2', 17_000, 'RECOVERED'), resume]);
    expect(e.update(20_000, [clearPhone], policy)).toEqual([]);
  });

  it('repeats the sound every 10 s until acknowledged, without a catch-up burst', () => {
    const e = tracker();
    e.update(0, [face], policy);
    e.update(10_000, [face], policy);
    expect(e.update(19_999, [face], policy)).toEqual([]);
    expect(e.update(20_000, [face], policy)).toEqual([alert(face.source, 1)]);
    expect(e.update(29_999, [face], policy)).toEqual([]);
    expect(e.update(30_000, [face], policy)).toEqual([alert(face.source, 2)]);
    // Sparse ticks never burst several missed sounds into the same instant.
    expect(e.update(80_000, [face], policy)).toEqual([alert(face.source, 3)]);
    expect(e.update(80_001, [face], policy)).toEqual([]);
    expect(e.acknowledge(81_000)).toEqual([end('1', 81_000, 'ACKNOWLEDGED'), resume]);
    expect(e.update(90_000, [face], policy)).toEqual([]);
  });

  it.each([false, true])(
    'does not pause or repeat with sound and auto-pause off (overlay %s)',
    (overlay) => {
      const e = tracker();
      const config = { autoPause: false, sound: false, overlay };
      e.update(0, [face], config);
      expect(e.update(10_000, [face], config)).toEqual([
        start('1', face.source, 0),
        ...(overlay ? [alert(face.source, 0)] : []),
      ]);
      expect(e.update(40_000, [face], config)).toEqual([]);
      expect(e.acknowledge(41_000)).toEqual([end('1', 41_000, 'ACKNOWLEDGED')]);
    },
  );

  it('acknowledges immediately; a persisting condition starts a new full grace at acknowledgement', () => {
    const e = tracker();
    e.update(0, [face], policy);
    e.update(10_000, [face], policy);
    expect(e.acknowledge(10_500)).toEqual([end('1', 10_500, 'ACKNOWLEDGED'), resume]);
    expect(e.update(20_499, [{ ...face, since: 0 }], policy)).toEqual([]);
    expect(e.update(20_500, [face], policy)).toEqual([
      start('2', face.source, 10_500),
      alert(face.source, 0),
      pause('2'),
    ]);
  });

  it('suspends at loss, discards pending evidence, and does not briefly resume when another cause opens', () => {
    const e = tracker();
    e.update(0, [face, hand], policy);
    e.update(10_000, [face], policy);
    expect(
      e.update(120_000, [{ ...face, state: 'suspended', since: 119_000 }, hand], policy),
    ).toEqual([
      end('1', 119_000, 'SESSION_PAUSED'),
      start('2', hand.source, 0),
      alert(hand.source, 0),
    ]);
    e.update(121_000, [face], policy);
    expect(e.update(140_000, [{ ...face, state: 'suspended' }], policy)).toEqual([]);
    expect(e.stop(141_000, 'PHASE_ENDED')).toEqual([end('2', 141_000, 'PHASE_ENDED')]);
    expect(e.update(145_000, [face, hand], policy)).toEqual([]);
    expect(e.acknowledge(146_000)).toEqual([]);
    expect(e.stop(148_000, 'SESSION_PAUSED')).toEqual([]);
  });

  it('accepts confirmed screen evidence with original onset; new RELEVANT recovers immediately', () => {
    const screen: EpisodeCondition = {
      source: 'SCREEN_IRRELEVANT',
      state: 'active',
      graceMs: 0,
      recoveryMs: 0,
      since: 1000,
    };
    const e = tracker();
    expect(e.update(6000, [screen], policy)).toEqual([
      start('1', screen.source, 1000),
      alert(screen.source, 0),
      pause('1'),
    ]);
    expect(e.update(7000, [{ ...screen, state: 'clear', since: 6500 }], policy)).toEqual([
      end('1', 6500, 'RECOVERED'),
      resume,
    ]);
    e.update(16_000, [{ ...screen, since: 11_000 }], policy);
    expect(e.acknowledge(17_000)).toEqual([end('2', 17_000, 'ACKNOWLEDGED'), resume]);
    expect(e.update(18_000, [{ ...screen, state: 'clear', since: 18_000 }], policy)).toEqual([]);
  });
});
