// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { HandMonitor } from './hand';
import type { SignalFrame } from './types';

type Hands = NonNullable<SignalFrame['hands']>;
function frame(
  t: number,
  state: Hands['state'],
  check: Hands['check'] = 'PASS',
  fps = 10,
): SignalFrame {
  return {
    t,
    source: 'PHONE_CAMERA',
    face: null,
    hands: { state, check },
    phoneDetected: null,
    fps,
  };
}
function withProfile(): HandMonitor {
  const monitor = new HandMonitor();
  monitor.setCalibration(true);
  return monitor;
}

describe('HAND from the bound Android companion', () => {
  it('accepts companion state, not webcam input or raw detector output (FR-ATT-09)', () => {
    const hand = withProfile();
    hand.push({ ...frame(0, 'PHONE'), source: 'WEBCAM' });
    expect(hand.evaluate(0).status).toBe('LOST');
    hand.push({ ...frame(1, 'IDLE'), phoneDetected: true });
    expect(hand.evaluate(1)).toMatchObject({ idle: true, phone: false, status: 'OK' });
    hand.push(frame(2, 'PHONE'));
    expect(hand.evaluate(2)).toMatchObject({ idle: false, phone: true });
    hand.push(frame(1, 'IDLE'));
    expect(hand.evaluate(2).phone).toBe(true);
  });

  it('gives uncalibrated priority yet keeps phone confirmation active (AC-ATT-18)', () => {
    const hand = withProfile();
    hand.push(frame(0, 'UNCALIBRATED'));
    hand.push(frame(1, 'IDLE', 'NO_HANDS'));
    expect(hand.evaluate(1)).toMatchObject({
      idle: false,
      idleSuspended: true,
      hint: 'UNCALIBRATED',
    });
    hand.push(frame(2, 'PHONE', 'NOISY'));
    expect(hand.evaluate(2)).toMatchObject({ phone: true, hint: 'UNCALIBRATED' });
    hand.setCalibration(true);
    hand.push(frame(3, 'IDLE', 'PENDING'));
    expect(hand.evaluate(3)).toMatchObject({ idle: true, hint: null });
  });

  it.each([
    ['NO_HANDS', 'MISSING_HANDS'],
    ['NOISY', 'CHECK_FAILED'],
  ] as const)(
    'suspends idle after %s until a check passes, not on PENDING (AC-ATT-20)',
    (check, hint) => {
      const hand = withProfile();
      hand.push(frame(0, 'IDLE', check));
      expect(hand.evaluate(0)).toMatchObject({ idle: false, idleSuspended: true, hint });
      hand.push(frame(1, 'PHONE', 'PENDING'));
      expect(hand.evaluate(1)).toMatchObject({ phone: true, hint });
      hand.push(frame(2, 'IDLE', 'PASS'));
      expect(hand.evaluate(2)).toMatchObject({ idle: true, hint: null });
    },
  );

  it('uses change and heartbeat timestamps for absent hands, never infers idleness (AC-ATT-15/16)', () => {
    const hand = withProfile();
    hand.push(frame(100, 'NO_HANDS'));
    expect(hand.evaluate(499)).toMatchObject({ idle: false, hint: null });
    hand.push(frame(500, 'IDLE'));
    expect(hand.evaluate(500).idle).toBe(true);
    hand.push(frame(600, 'NO_HANDS'));
    hand.push(frame(5600, 'NO_HANDS'));
    hand.push(frame(10600, 'NO_HANDS'));
    expect(hand.evaluate(15600)).toMatchObject({ idle: false, hint: null });
    expect(hand.evaluate(15601)).toMatchObject({ idle: false, hint: 'MISSING_HANDS' });
    hand.push(frame(15602, 'WORKING'));
    expect(hand.evaluate(15602)).toMatchObject({ idle: false, hint: null });
  });

  it('suspends both conditions only after sustained low fps and starts fresh on recovery', () => {
    const hand = withProfile();
    hand.push(frame(0, 'PHONE', 'PASS', 0.5));
    hand.push(frame(5000, 'PHONE', 'PASS', 0.5));
    expect(hand.evaluate(10000).phone).toBe(true);
    expect(hand.evaluate(10001)).toMatchObject({
      phone: false,
      idle: false,
      suspended: true,
      hint: 'LOW_FPS',
    });
    hand.push(frame(10002, 'IDLE', 'PENDING', 1));
    expect(hand.evaluate(10002)).toMatchObject({ idle: true, suspended: false, status: 'OK' });
  });

  it('suspends on socket loss or 15 s without any signal; heartbeats refresh the binding', () => {
    const hand = withProfile();
    hand.push(frame(0, 'IDLE'));
    hand.push(frame(5000, 'IDLE'));
    expect(hand.evaluate(19999).idle).toBe(true);
    expect(hand.evaluate(20000)).toMatchObject({
      idle: false,
      phone: false,
      suspended: true,
      status: 'LOST',
    });
    hand.push(frame(20001, 'IDLE'));
    expect(hand.evaluate(20001).hint).toBe('UNCALIBRATED');
    hand.setCalibration(true);
    hand.push(frame(20002, 'PHONE'));
    hand.disconnect();
    expect(hand.evaluate(20003)).toMatchObject({ phone: false, status: 'LOST' });
    hand.push(frame(20004, 'IDLE'));
    expect(hand.evaluate(20004).idle).toBe(false);
  });

  it('detects an unobserved disconnect at the next message, but retains calibration across a focus reset', () => {
    const hand = withProfile();
    hand.push(frame(0, 'IDLE', 'NOISY'));
    hand.reset();
    expect(hand.evaluate(1000).status).toBe('LOST');
    hand.push(frame(2000, 'IDLE', 'PENDING'));
    expect(hand.evaluate(2000).idle).toBe(true);
    hand.push(frame(17000, 'IDLE'));
    expect(hand.evaluate(17000)).toMatchObject({ idle: false, hint: 'UNCALIBRATED' });
  });
});
