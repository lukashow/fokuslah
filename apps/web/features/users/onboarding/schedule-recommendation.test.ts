import { describe, expect, it } from 'vitest';
import { rankForMinutes, describeDays, hoursLabel } from './types';
import { recommendSchedule } from './schedule-recommendation';

describe('rankForMinutes', () => {
  it('maps the four goal bands to their rank', () => {
    expect(rankForMinutes(15)).toBe('SPROUT');
    expect(rankForMinutes(45)).toBe('SPROUT');
    expect(rankForMinutes(60)).toBe('MAKER');
    expect(rankForMinutes(105)).toBe('MAKER');
    expect(rankForMinutes(120)).toBe('ARCHITECT');
    expect(rankForMinutes(210)).toBe('ARCHITECT');
    expect(rankForMinutes(225)).toBe('GRANDMASTER');
    expect(rankForMinutes(360)).toBe('GRANDMASTER');
  });
});

describe('describeDays', () => {
  it('recognises the weekly presets and custom selections', () => {
    expect(describeDays([])).toBe('NONE');
    expect(describeDays(['MONDAY', 'TUESDAY'])).toBe('CUSTOM');
    expect(describeDays(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'])).toBe('WEEKDAYS');
    expect(describeDays(['SATURDAY', 'SUNDAY'])).toBe('WEEKENDS');
    expect(
      describeDays(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']),
    ).toBe('EVERY_DAY');
  });
});

describe('hoursLabel', () => {
  it('drops the decimal for whole hours', () => {
    expect(hoursLabel(90)).toBe('1.5');
    expect(hoursLabel(120)).toBe('2');
  });
});

describe('recommendSchedule', () => {
  it('keeps a midday recommendation inside the alert window', () => {
    const result = recommendSchedule({
      alertness: 'MIDDAY',
      commitment: 'NONE',
      span: 'MEDIUM',
    });
    expect(result.startTime).toBe('09:00');
    expect(result.endTime).toBe('09:45');
    expect(result.days).toHaveLength(5);
    expect(result.rationale).toBe('ALERT');
  });

  it('moves past a fixed morning commitment', () => {
    const result = recommendSchedule({
      alertness: 'MIDDAY',
      commitment: 'MORNING',
      span: 'SHORT',
    });
    expect(result.startTime).toBe('12:00');
    expect(result.endTime).toBe('12:25');
    expect(result.rationale).toBe('CLEAR_OF_COMMITMENTS');
  });

  it('uses weekend keywords without storing the note', () => {
    const result = recommendSchedule({
      alertness: 'NIGHT',
      commitment: 'NONE',
      span: 'LONG',
      note: 'football on the weekend',
    });
    expect(result.days).toEqual(['SATURDAY', 'SUNDAY']);
    expect(result.rationale).toBe('DEEP_BLOCK');
  });
});
