import { describe, expect, it } from 'vitest';
import vectors from './__fixtures__/productivity-vectors.json';
import {
  computeSessionMetrics,
  type SessionDistraction,
  type SessionTimelineEvent,
} from './productivity';

describe('computeSessionMetrics test vectors (BR-PRD §2.1)', () => {
  for (const vector of vectors) {
    it(`${vector.name} matches the expected focus, violation, productive and percent`, () => {
      const metrics = computeSessionMetrics(
        vector.events as SessionTimelineEvent[],
        vector.distractions as SessionDistraction[],
        Number.MAX_SAFE_INTEGER,
      );
      expect(metrics.focusSeconds).toBe(vector.expected.focusSeconds);
      expect(metrics.violationSeconds).toBe(vector.expected.violationSeconds);
      expect(metrics.productiveSeconds).toBe(vector.expected.productiveSeconds);
      expect(metrics.productivityPercent).toBe(vector.expected.productivityPercent);
      if ('perTask' in vector.expected) {
        expect(metrics.perTask).toEqual(vector.expected.perTask);
      }
    });
  }

  it('attributes time to the task that was current (V9 invariant)', () => {
    const vector = vectors.find((item) => item.name === 'V9')!;
    const metrics = computeSessionMetrics(
      vector.events as SessionTimelineEvent[],
      vector.distractions as SessionDistraction[],
      Number.MAX_SAFE_INTEGER,
    );
    const focus = metrics.perTask.reduce((sum, task) => sum + task.focusSeconds, 0);
    expect(focus).toBe(metrics.focusSeconds);
  });

  it('stops attributing time after the current task is cleared (BR-PRD-11)', () => {
    const metrics = computeSessionMetrics(
      [
        { type: 'STARTED', at: 0, taskId: 'a' },
        { type: 'CURRENT_TASK_CHANGED', at: 600, taskId: null },
        { type: 'ENDED', at: 900 },
      ],
      [],
      900,
    );
    expect(metrics.perTask).toEqual([{ taskId: 'a', focusSeconds: 600, productiveSeconds: 600 }]);
    expect(metrics.focusSeconds).toBe(900);
  });

  it('unions overlapping violations and ignores intercepts', () => {
    const metrics = computeSessionMetrics(
      [
        { type: 'STARTED', at: 0 },
        { type: 'ENDED', at: 100 },
      ],
      [
        { kind: 'VIOLATION', source: 'FACE_ABSENT', startedAt: 10, endedAt: 60 },
        { kind: 'VIOLATION', source: 'FACE_ABSENT', startedAt: 40, endedAt: 80 },
        { kind: 'INTERCEPT', source: 'DISTRACTING_SITE', startedAt: 20, endedAt: 30 },
      ],
      100,
    );
    expect(metrics.violationSeconds).toBe(70);
    expect(metrics.interceptCount).toBe(1);
  });
});

describe('BR-PRD-07 planned focus time', () => {
  it('includes not-yet-started remaining cycles', () => {
    const metrics = computeSessionMetrics(
      [
        { type: 'STARTED', at: 0, plannedSeconds: 1500 },
        { type: 'ENDED', at: 900 },
      ],
      [],
      900,
      4 * 1500,
    );
    expect(metrics.focusSeconds).toBe(900);
    expect(metrics.plannedFocusSeconds).toBe(6000);
  });

  it('adds extensions of started focus phases', () => {
    const metrics = computeSessionMetrics(
      [
        { type: 'STARTED', at: 0, plannedSeconds: 1500 },
        { type: 'PHASE_EXTENDED', at: 600, plannedSeconds: 900 },
        { type: 'ENDED', at: 2400 },
      ],
      [],
      2400,
      1500,
    );
    expect(metrics.plannedFocusSeconds).toBe(2400);
  });
});
