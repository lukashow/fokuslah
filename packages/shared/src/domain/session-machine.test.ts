import { describe, expect, it } from 'vitest';
import {
  SessionTransitionError,
  completionRatio,
  getPhaseRemainingSeconds,
  transitionSession,
  type SessionState,
  type TimerConfig,
} from './session-machine';

const config: TimerConfig = {
  preset: 'CLASSIC',
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
  plannedCycles: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
};

const initial = (overrides: Partial<SessionState> = {}): SessionState => ({
  status: 'ACTIVE',
  currentPhase: 'FOCUS',
  currentCycle: 1,
  runState: 'PAUSED',
  pauseReason: 'PHASE_BOUNDARY',
  phaseStartedAt: 0,
  phasePlannedSeconds: 0,
  phaseElapsedSeconds: 0,
  runStateChangedAt: 0,
  timerConfig: config,
  endReason: null,
  taskIds: [],
  currentTaskId: null,
  phaseExtensionSeconds: 0,
  ...overrides,
});

describe('transitionSession', () => {
  it('starts a focus phase running at cycle 1', () => {
    const { state, events } = transitionSession(initial(), { type: 'start' }, 1_000);
    expect(state).toMatchObject({ currentPhase: 'FOCUS', currentCycle: 1, runState: 'RUNNING' });
    expect(state.phasePlannedSeconds).toBe(1500);
    expect(events).toEqual(['STARTED', 'PHASE_STARTED']);
  });

  it('freezes whole elapsed seconds when a pause lands mid-second', () => {
    let state = transitionSession(initial(), { type: 'start' }, 0).state;
    state = transitionSession(state, { type: 'pause' }, 431).state;
    expect(state.phaseElapsedSeconds).toBe(0);
    state = transitionSession(state, { type: 'resume' }, 431).state;
    state = transitionSession(state, { type: 'pause' }, 1_431).state;
    expect(state.phaseElapsedSeconds).toBe(1);
  });

  it('rejects advance before the phase is due (AC-SES-03)', () => {
    const running = transitionSession(initial(), { type: 'start' }, 0).state;
    expect(() => transitionSession(running, { type: 'advance' }, 1000)).toThrow(
      SessionTransitionError,
    );
    expect(() => transitionSession(running, { type: 'advance' }, 1000)).toThrow(
      expect.objectContaining({ code: 'SESSION_PHASE_NOT_DUE' }),
    );
  });

  it.each(['FOCUS', 'SHORT_BREAK', 'LONG_BREAK'] as const)(
    'AC-SCR-11: confirmed extension loss freezes a running %s until explicit resume',
    (currentPhase) => {
      const state = initial({
        currentPhase,
        runState: 'RUNNING',
        pauseReason: null,
        phasePlannedSeconds: 65,
      });
      const loss = transitionSession(state, { type: 'extension-disconnected' }, 64_000);
      expect(loss.events).toEqual(['PAUSED']);
      expect(loss.state).toMatchObject({
        runState: 'PAUSED',
        pauseReason: 'EXTENSION_DISCONNECTED',
        phaseElapsedSeconds: 64,
        runStateChangedAt: 64_000,
      });
      expect(getPhaseRemainingSeconds(loss.state, 99_000)).toBe(1);
      expect(transitionSession(loss.state, { type: 'extension-disconnected' }, 99_000)).toEqual({
        state: loss.state,
        events: [],
      });
      for (const type of ['start', 'auto-resume', 'skip-break', 'advance'] as const)
        expect(() => transitionSession(loss.state, { type }, 99_000)).toThrow(
          SessionTransitionError,
        );
      expect(transitionSession(loss.state, { type: 'end' }, 99_000).events).toEqual(['ENDED']);
      const resume = transitionSession(loss.state, { type: 'resume' }, 99_000);
      expect(getPhaseRemainingSeconds(resume.state, 99_000)).toBe(1);
    },
  );

  it('AC-SCR-11: freezes AUTO_PAUSED without recovery and preserves an existing pause reason', () => {
    const auto = initial({
      runState: 'AUTO_PAUSED',
      pauseReason: null,
      phaseElapsedSeconds: 30,
      phasePlannedSeconds: 60,
    });
    const loss = transitionSession(auto, { type: 'extension-disconnected' }, 90_000);
    expect(loss.state).toMatchObject({
      phaseElapsedSeconds: 30,
      pauseReason: 'EXTENSION_DISCONNECTED',
    });
    expect(loss.events).toEqual(['PAUSED']);
    for (const pauseReason of ['USER', 'PHASE_BOUNDARY', 'HOST_LOST'] as const) {
      const state = initial({ pauseReason });
      expect(transitionSession(state, { type: 'extension-disconnected' }, 90_000)).toEqual({
        state,
        events: [],
      });
    }
  });

  it('runs FOCUS → SHORT_BREAK → FOCUS → COMPLETED with two cycles (AC-SES-04)', () => {
    let state = transitionSession(
      initial({ timerConfig: { ...config, plannedCycles: 2, cyclesBeforeLongBreak: 2 } }),
      { type: 'start' },
      0,
    ).state;
    state = transitionSession(state, { type: 'advance' }, 1500 * 1000).state;
    expect(state).toMatchObject({
      currentPhase: 'SHORT_BREAK',
      currentCycle: 1,
      runState: 'RUNNING',
    });
    state = transitionSession(state, { type: 'advance' }, 1800 * 1000).state;
    expect(state).toMatchObject({ currentPhase: 'FOCUS', currentCycle: 2, runState: 'PAUSED' });
    state = transitionSession(state, { type: 'resume' }, 1801 * 1000).state;
    state = transitionSession(state, { type: 'advance' }, (1801 + 1500) * 1000).state;
    expect(state).toMatchObject({ status: 'COMPLETED', endReason: 'PLANNED_CYCLES_DONE' });
  });

  it('pauses at a phase boundary when autoStartBreaks is false (AC-SES-05)', () => {
    let state = transitionSession(
      initial({ timerConfig: { ...config, autoStartBreaks: false } }),
      { type: 'start' },
      0,
    ).state;
    state = transitionSession(state, { type: 'advance' }, 1500 * 1000).state;
    expect(state).toMatchObject({
      currentPhase: 'SHORT_BREAK',
      runState: 'PAUSED',
      pauseReason: 'PHASE_BOUNDARY',
    });
  });

  it('caps focus extensions at 60 minutes (AC-SES-06)', () => {
    let state = transitionSession(initial(), { type: 'start' }, 0).state;
    for (let index = 0; index < 4; index += 1) {
      state = transitionSession(state, { type: 'extend', minutes: 15 }, index * 1000).state;
    }
    expect(state.phasePlannedSeconds).toBe(1500 + 3600);
    expect(() => transitionSession(state, { type: 'extend', minutes: 15 }, 5000)).toThrow(
      expect.objectContaining({ code: 'SESSION_EXTENSION_LIMIT' }),
    );
  });

  it('ends COMPLETED at 60% and ABORTED at 40% of planned focus (AC-SES-07)', () => {
    const single = { ...config, plannedCycles: 1 };
    const at = (elapsed: number) =>
      completionRatio(
        initial({
          timerConfig: single,
          currentPhase: 'FOCUS',
          phaseElapsedSeconds: elapsed,
          phasePlannedSeconds: 1500,
          runState: 'PAUSED',
        }),
        0,
      );
    expect(at(600)).toBeCloseTo(0.4);
    expect(at(900)).toBeCloseTo(0.6);
    const completed = initial({
      timerConfig: single,
      phaseElapsedSeconds: 900,
      phasePlannedSeconds: 1500,
    });
    const aborted = initial({
      timerConfig: single,
      phaseElapsedSeconds: 600,
      phasePlannedSeconds: 1500,
    });
    expect(transitionSession(completed, { type: 'end' }, 0).state.status).toBe('COMPLETED');
    expect(transitionSession(aborted, { type: 'end' }, 0).state.status).toBe('ABORTED');
  });

  it('counts a completed focus phase while sitting in its break', () => {
    const ratio = completionRatio(
      initial({
        timerConfig: { ...config, plannedCycles: 2 },
        currentPhase: 'SHORT_BREAK',
        currentCycle: 1,
        phasePlannedSeconds: 300,
        runState: 'PAUSED',
      }),
      0,
    );
    expect(ratio).toBeCloseTo(0.5);
  });

  it('includes focus extensions in the planned time', () => {
    // 25 min focus extended by 30 min: 1500 s of 3300 s planned is 45 %, not 100 %.
    const ratio = completionRatio(
      initial({
        timerConfig: { ...config, plannedCycles: 1 },
        currentPhase: 'FOCUS',
        phasePlannedSeconds: 1500 + 1800,
        phaseExtensionSeconds: 1800,
        phaseElapsedSeconds: 1500,
        runState: 'PAUSED',
      }),
      0,
    );
    expect(ratio).toBeCloseTo(1500 / 3300);
  });

  it('freezes the countdown while auto-paused (V3 §3.1)', () => {
    const running = transitionSession(initial(), { type: 'start' }, 0).state;
    const autoPaused = transitionSession(
      running,
      { type: 'auto-pause', violationId: 'v' },
      610_000,
    ).state;
    // Focus time keeps accruing (BR-PRD-02) but the timer stays at 890 s.
    expect(getPhaseRemainingSeconds(autoPaused, 700_000)).toBe(1500 - 610);
  });

  it('does not count paused time in the remaining seconds', () => {
    const running = transitionSession(initial(), { type: 'start' }, 0).state;
    expect(getPhaseRemainingSeconds(running, 60_000)).toBe(1440);
    const paused = transitionSession(running, { type: 'pause' }, 60_000).state;
    expect(getPhaseRemainingSeconds(paused, 600_000)).toBe(1440);
  });

  it('validates session task limits and the current task', () => {
    const state = transitionSession(initial(), { type: 'start' }, 0).state;
    expect(() =>
      transitionSession(
        state,
        { type: 'set-tasks', taskIds: ['1', '2', '3', '4', '5', '6'], currentTaskId: '1' },
        0,
      ),
    ).toThrow(expect.objectContaining({ code: 'SESSION_TASK_LIMIT' }));
    expect(() =>
      transitionSession(state, { type: 'set-tasks', taskIds: ['1'], currentTaskId: null }, 0),
    ).toThrow(expect.objectContaining({ code: 'SESSION_TASK_INVALID' }));
  });
});
