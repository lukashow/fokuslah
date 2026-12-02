import { describe, expect, it } from 'vitest';
import {
  addLocalDays,
  eachLocalDate,
  localDateOf,
  localTimeOf,
  localTimeToMinutes,
  localToday,
  minutesToLocalTime,
  parseLocalDate,
  resolveLocalInstant,
  weekdayOfLocalDate,
} from './time';

const BERLIN = 'Europe/Berlin';
const NEW_YORK = 'America/New_York';
const KUALA_LUMPUR = 'Asia/Kuala_Lumpur';

describe('calendar local dates', () => {
  it('moves across month and year boundaries', () => {
    expect(addLocalDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addLocalDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addLocalDays('2024-02-28', 1)).toBe('2024-02-29');
  });

  it('builds inclusive ranges and rejects inverted ones', () => {
    expect(eachLocalDate('2026-03-01', '2026-03-03')).toEqual([
      '2026-03-01',
      '2026-03-02',
      '2026-03-03',
    ]);
    expect(() => eachLocalDate('2026-03-03', '2026-03-01')).toThrow('Invalid local date range');
  });

  it('maps local dates to Monday-first weekdays', () => {
    expect(weekdayOfLocalDate('2026-03-02')).toBe('MONDAY');
    expect(weekdayOfLocalDate('2026-03-08')).toBe('SUNDAY');
    expect(weekdayOfLocalDate('2024-02-29')).toBe('THURSDAY');
  });

  it('round-trips wall-clock minutes', () => {
    expect(localTimeToMinutes('00:00')).toBe(0);
    expect(localTimeToMinutes('23:45')).toBe(1425);
    expect(minutesToLocalTime(1425)).toBe('23:45');
    expect(minutesToLocalTime(24 * 60 + 15)).toBe('00:15');
    expect(() => localTimeToMinutes('24:00')).toThrow('Invalid local time');
    expect(() => parseLocalDate('2026-3-1')).toThrow('Invalid local date');
  });
});

describe('BR-CAL-01: local time resolution across DST', () => {
  it('resolves a normal Berlin wall time', () => {
    expect(resolveLocalInstant('2026-03-28', '09:00', BERLIN).toISOString()).toBe(
      '2026-03-28T08:00:00.000Z',
    );
  });

  it('shifts a non-existent Berlin spring time to the first valid instant', () => {
    // 2026-03-29: 02:00 CET jumps to 03:00 CEST.
    expect(resolveLocalInstant('2026-03-29', '02:30', BERLIN).toISOString()).toBe(
      '2026-03-29T01:00:00.000Z',
    );
    expect(localTimeOf(resolveLocalInstant('2026-03-29', '02:30', BERLIN), BERLIN)).toBe('03:00');
  });

  it('returns the exact transition instant for every minute in the gap', () => {
    expect(resolveLocalInstant('2026-03-29', '02:00', BERLIN).toISOString()).toBe(
      '2026-03-29T01:00:00.000Z',
    );
    expect(resolveLocalInstant('2026-03-29', '02:45', BERLIN).toISOString()).toBe(
      '2026-03-29T01:00:00.000Z',
    );
  });

  it('uses the first occurrence for an ambiguous Berlin autumn time', () => {
    // 2026-10-25: 03:00 CEST falls back to 02:00 CET; 02:30 happens twice.
    const first = resolveLocalInstant('2026-10-25', '02:30', BERLIN);
    expect(first.toISOString()).toBe('2026-10-25T00:30:00.000Z');
    expect(offsetHours(first, BERLIN)).toBe(2);
  });

  it('handles the New York spring gap and autumn overlap', () => {
    expect(resolveLocalInstant('2026-03-08', '02:30', NEW_YORK).toISOString()).toBe(
      '2026-03-08T07:00:00.000Z',
    );
    const ambiguous = resolveLocalInstant('2026-11-01', '01:30', NEW_YORK);
    expect(ambiguous.toISOString()).toBe('2026-11-01T05:30:00.000Z');
    expect(offsetHours(ambiguous, NEW_YORK)).toBe(-4);
  });

  it('leaves a fixed-offset zone untouched', () => {
    expect(resolveLocalInstant('2026-03-29', '02:30', KUALA_LUMPUR).toISOString()).toBe(
      '2026-03-28T18:30:00.000Z',
    );
  });

  it('reads the local date, time and today in the user timezone', () => {
    const instant = new Date('2026-03-29T23:30:00.000Z');
    expect(localDateOf(instant, KUALA_LUMPUR)).toBe('2026-03-30');
    expect(localTimeOf(instant, KUALA_LUMPUR)).toBe('07:30');
    expect(localToday(instant, BERLIN)).toBe('2026-03-30');
    expect(localDateOf(instant, NEW_YORK)).toBe('2026-03-29');
  });
});

function offsetHours(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const wall = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour'),
    value('minute'),
  );
  return (wall - instant.getTime()) / 3_600_000;
}
