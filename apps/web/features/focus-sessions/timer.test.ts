import { describe, expect, it } from 'vitest';
import { clockOffsetMs, formatClock, readTimer, serverNowMs } from './timer';

const base = {
  runState: 'RUNNING' as const,
  phasePlannedSeconds: 1500,
  phaseElapsedSeconds: 100,
  runStateChangedAt: '2026-12-01T10:00:00.000Z',
  serverTime: '2026-12-01T10:00:00.000Z',
};

describe('focus session timer', () => {
  it('derives the remaining time from the server state plus the measured offset', () => {
    const clientNow = Date.parse('2026-12-01T10:00:30.000Z');
    const offset = clockOffsetMs(base.serverTime, clientNow);
    // The state snapshot was taken 30 s ago; the server clock and the client agree here.
    expect(offset).toBe(-30_000);
    expect(serverNowMs(offset, clientNow)).toBe(Date.parse(base.serverTime));
  });

  it('counts running time forward from the snapshot instead of a local counter', () => {
    const readout = readTimer(base, Date.parse('2026-12-01T10:00:30.000Z'));
    expect(readout.elapsedSeconds).toBe(130);
    expect(readout.remainingSeconds).toBe(1370);
    expect(readout.progress).toBeCloseTo(130 / 1500);
  });

  it('counts from the last transition even when the server snapshot is stale', () => {
    // A read between commands keeps the persisted elapsed seconds; the running
    // time since `runStateChangedAt` is what moves the display.
    const readout = readTimer(
      {
        runState: 'RUNNING',
        phasePlannedSeconds: 1500,
        phaseElapsedSeconds: 0,
        runStateChangedAt: '2026-12-01T09:50:00.000Z',
      },
      Date.parse('2026-12-01T10:00:00.000Z'),
    );
    expect(readout.elapsedSeconds).toBe(600);
    expect(readout.remainingSeconds).toBe(900);
  });

  it('freezes the remaining time while paused', () => {
    const readout = readTimer(
      { ...base, runState: 'PAUSED' },
      Date.parse('2026-12-01T10:20:00.000Z'),
    );
    expect(readout.elapsedSeconds).toBe(100);
    expect(readout.remainingSeconds).toBe(1400);
  });

  it('keeps counting while auto-paused (BR-PRD-02)', () => {
    const readout = readTimer(
      { ...base, runState: 'AUTO_PAUSED' },
      Date.parse('2026-12-01T10:20:00.000Z'),
    );
    expect(readout.elapsedSeconds).toBeGreaterThan(100);
  });

  it('never reports negative remaining time after the phase is due', () => {
    const readout = readTimer(base, Date.parse('2026-12-01T10:40:00.000Z'));
    expect(readout.remainingSeconds).toBe(0);
    expect(readout.progress).toBe(1);
  });

  it('formats clock values deterministically', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(3661)).toBe('1:01:01');
  });
});
