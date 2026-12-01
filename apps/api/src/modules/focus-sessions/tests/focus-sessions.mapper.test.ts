import { describe, expect, it } from 'vitest';
import type { FocusSessionEventRow, FocusSessionRow } from '../focus-sessions.repository';
import { buildMetrics, toTimeline } from '../focus-sessions.mapper';

const start = new Date('2026-12-01T08:00:00.000Z');
const at = (seconds: number) => new Date(start.getTime() + seconds * 1000);

const timerConfig = {
  preset: 'CLASSIC' as const,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
  plannedCycles: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
};

const row = {
  startedAt: start,
  endedAt: at(1500),
  timerConfig,
} as FocusSessionRow;

function event(
  type: FocusSessionEventRow['type'],
  seconds: number,
  payload: FocusSessionEventRow['payload'],
): FocusSessionEventRow {
  return {
    id: `${type}-${seconds}`,
    sessionId: 'session',
    type,
    occurredAt: at(seconds),
    payload,
    createdAt: at(seconds),
  } as FocusSessionEventRow;
}

describe('focus session event timeline', () => {
  it('maps STARTED, PHASE_STARTED and task changes into metric events', () => {
    const events = [
      event('STARTED', 0, {
        taskIds: ['00000000-0000-4000-8000-00000000000a'],
        currentTaskId: '00000000-0000-4000-8000-00000000000a',
      }),
      event('PHASE_STARTED', 0, { phase: 'FOCUS', cycle: 1 }),
      event('CURRENT_TASK_CHANGED', 900, {
        currentTaskId: '00000000-0000-4000-8000-00000000000b',
      }),
      event('ENDED', 1500, { endReason: 'USER_STOPPED' }),
    ];

    const timeline = toTimeline(events, timerConfig, start);
    expect(timeline).toMatchObject([
      { type: 'STARTED', at: 0 },
      { type: 'PHASE_STARTED', at: 0, phase: 'FOCUS', plannedSeconds: 1500 },
      { type: 'CURRENT_TASK_CHANGED', at: 900, taskId: '00000000-0000-4000-8000-00000000000b' },
      { type: 'ENDED', at: 1500 },
    ]);
  });

  it('BR-PRD-10 vector V9: per-task attribution across a task switch', () => {
    const events = [
      event('STARTED', 0, {
        taskIds: ['00000000-0000-4000-8000-00000000000a'],
        currentTaskId: '00000000-0000-4000-8000-00000000000a',
      }),
      event('PHASE_STARTED', 0, { phase: 'FOCUS', cycle: 1 }),
      event('CURRENT_TASK_CHANGED', 900, {
        currentTaskId: '00000000-0000-4000-8000-00000000000b',
      }),
      event('ENDED', 1500, { endReason: 'USER_STOPPED' }),
    ];
    const distractions = [
      {
        id: 'violation',
        sessionId: 'session',
        userId: '00000000-0000-4000-8000-000000000099',
        kind: 'VIOLATION' as const,
        source: 'FACE_ABSENT' as const,
        startedAt: at(800),
        endedAt: at(1000),
        endReason: 'RECOVERED' as const,
        category: null,
        target: null,
        platform: null,
        createdAt: at(800),
      },
    ];

    const metrics = buildMetrics(row, events, distractions, at(1500));

    expect(metrics.focusSeconds).toBe(1500);
    expect(metrics.violationSeconds).toBe(200);
    expect(metrics.productiveSeconds).toBe(1300);
    expect(metrics.productivityPercent).toBe(86.7);
    expect(metrics.perTask).toEqual([
      { taskId: '00000000-0000-4000-8000-00000000000a', focusSeconds: 900, productiveSeconds: 800 },
      { taskId: '00000000-0000-4000-8000-00000000000b', focusSeconds: 600, productiveSeconds: 500 },
    ]);
  });

  it('BR-PRD-07: plans the remaining cycles and every focus extension', () => {
    const events = [
      event('STARTED', 0, { taskIds: [], currentTaskId: null }),
      event('PHASE_STARTED', 0, { phase: 'FOCUS', cycle: 1 }),
      event('PHASE_EXTENDED', 600, { minutes: 15 }),
      event('ENDED', 900, { endReason: 'USER_STOPPED' }),
    ];
    const metrics = buildMetrics(row, events, [], at(900));
    // 4 planned cycles × 25 min + a 15-minute extension, even though only 15 min ran.
    expect(metrics.focusSeconds).toBe(900);
    expect(metrics.plannedFocusSeconds).toBe(4 * 1500 + 900);
  });

  it('serializes live metrics as whole seconds between event timestamps', () => {
    // Regression: requests milliseconds after `start` produced fractional metric
    // seconds and the response schema rejected the state with a 500.
    const events = [
      event('STARTED', 0, { taskIds: [], currentTaskId: null }),
      event('PHASE_STARTED', 0, { phase: 'FOCUS', cycle: 1 }),
    ];
    const metrics = buildMetrics(
      { ...row, endedAt: null } as FocusSessionRow,
      events,
      [],
      new Date(start.getTime() + 34),
    );

    expect(metrics.totalSeconds).toBe(0);
    expect(metrics.focusSeconds).toBe(0);
    for (const value of [
      metrics.totalSeconds,
      metrics.focusSeconds,
      metrics.productiveSeconds,
      metrics.breakSeconds,
      metrics.pausedSeconds,
      metrics.violationSeconds,
    ]) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});
