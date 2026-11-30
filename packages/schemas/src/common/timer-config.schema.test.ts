import { describe, expect, it } from 'vitest';
import { TimerConfigSchema } from './timer-config.schema';

const timer = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
  plannedCycles: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
};

describe('TimerConfigSchema', () => {
  it('accepts a named preset', () => {
    expect(TimerConfigSchema.parse({ ...timer, preset: 'CLASSIC' }).preset).toBe('CLASSIC');
  });

  it('accepts a custom timer with a null preset', () => {
    expect(TimerConfigSchema.parse({ ...timer, preset: null }).preset).toBeNull();
  });

  it('rejects out-of-range durations', () => {
    expect(() => TimerConfigSchema.parse({ ...timer, preset: null, focusMinutes: 4 })).toThrow();
  });
});
